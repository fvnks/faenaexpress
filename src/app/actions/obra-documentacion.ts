"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { recordObraAudit } from "@/lib/obra-audit";
import { syncObraDocumentNotifications } from "@/lib/obra-document-notifications";
import { obraCanWrite, requireObraContext } from "@/lib/obra-auth";
import {
  esDecisionDocumento,
  esDisciplinaDocumentoObra,
  esEstadoDocumentoObra,
  esEtapaDocumentoObra,
  esTipoDocumentoObra,
  ESTADO_DOCUMENTO_LABELS,
  RETENCION_DOCUMENTOS_DIAS,
  puedeTransicionar,
  revisionParaVersion,
} from "@/lib/obra-documentacion";
import { puedeAprobarDocumento, puedeVisarDocumento } from "@/lib/obra-permissions";
import type { ObraActionState } from "./obra-avance";

const MAX_BYTES = 10 * 1024 * 1024;

/** Una revisión nueva invalida cualquier visado anterior. */
const VISADO_LIMPIO = {
  visadoById: null,
  visadoAt: null,
  visadoNota: null,
  visadoVersion: null,
  visadoHash: null,
};
const TIPOS_ADMITIDOS = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
  "text/xml",
  "application/xml",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/zip",
  "application/octet-stream",
]);
const EXTENSIONES_ADMITIDAS = /\.(pdf|jpe?g|png|webp|txt|xml|doc|docx|xls|xlsx|zip)$/i;

type ArchivoDocObra = {
  bytes: Uint8Array<ArrayBuffer>;
  fileName: string;
  mimeType: string;
  sha256: string;
};

/** Lee un adjunto opcional. Tope y tipo se validan en el servidor, no en el formulario. */
async function leerArchivo(
  formData: FormData,
): Promise<{ archivo: ArchivoDocObra | null; error?: string }> {
  const archivo = formData.get("file");
  if (!(archivo instanceof File) || archivo.size === 0) return { archivo: null };
  if (archivo.size > MAX_BYTES) return { archivo: null, error: "El archivo supera los 10 MB." };

  const mimeType = archivo.type || "application/octet-stream";
  if (!TIPOS_ADMITIDOS.has(mimeType)) {
    return { archivo: null, error: "Formato de archivo no admitido." };
  }
  if (mimeType === "application/octet-stream" && !EXTENSIONES_ADMITIDAS.test(archivo.name)) {
    return { archivo: null, error: "Formato de archivo no admitido." };
  }

  const bytes = new Uint8Array(await archivo.arrayBuffer());
  return {
    archivo: {
      bytes,
      fileName: archivo.name || "documento",
      mimeType,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    },
  };
}

/** Fecha de calendario (YYYY-MM-DD) al mediodía UTC, igual que las fechas de obra. */
function fechaCampo(valor: string): Date | null {
  const texto = valor.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) ? new Date(`${texto}T12:00:00.000Z`) : null;
}

function metadatos(formData: FormData) {
  return {
    codigo: String(formData.get("codigo") ?? "").trim().slice(0, 40) || null,
    disciplina: String(formData.get("disciplina") ?? "").trim(),
    etapa: String(formData.get("etapa") ?? "").trim(),
    fechaEmision: fechaCampo(String(formData.get("fechaEmision") ?? "")),
    fechaRecepcion: fechaCampo(String(formData.get("fechaRecepcion") ?? "")),
  };
}

function validarMetadatos(m: ReturnType<typeof metadatos>): string | null {
  if (m.disciplina && !esDisciplinaDocumentoObra(m.disciplina)) return "Disciplina no válida.";
  if (m.etapa && !esEtapaDocumentoObra(m.etapa)) return "Etapa no válida.";
  return null;
}

/** Recalcula las alertas tras escribir, sin que un fallo de aviso rompa la operación. */
async function sincronizarAlertas(obraId: string): Promise<void> {
  try {
    await syncObraDocumentNotifications(obraId);
  } catch (error) {
    console.error("No se pudieron recalcular las alertas de documentos de la obra:", error);
  }
}

/** La correlación siempre se resuelve dentro de la obra activa. */
async function validarCorrelacion(
  obraId: string,
  partidaId: string,
  subcontratoId: string,
): Promise<string | null> {
  if (partidaId) {
    const partida = await db.partida.findFirst({ where: { id: partidaId, obraId }, select: { id: true } });
    if (!partida) return "La partida no pertenece a esta obra.";
  }
  if (subcontratoId) {
    const subcontrato = await db.subcontrato.findFirst({ where: { id: subcontratoId, obraId }, select: { id: true } });
    if (!subcontrato) return "El subcontrato no pertenece a esta obra.";
  }
  return null;
}

async function validarResponsable(responsableId: string, obraId: string): Promise<string | null> {
  if (!responsableId) return null;
  const miembro = await db.obraMembership.findFirst({
    where: { userId: responsableId, obraId, active: true },
    select: { id: true },
  });
  return miembro ? null : "El responsable debe ser miembro activo de la obra.";
}

/** Crea un documento en la obra: versión 0, primer evento y fingerprint del adjunto. */
export async function crearDocumentoObra(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos")) return { error: "Tu rol no permite crear documentación." };

  const tipo = String(formData.get("tipo") ?? "");
  const titulo = String(formData.get("titulo") ?? "").trim();
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const responsableId = String(formData.get("responsableId") ?? "");
  const fechaVencimiento = fechaCampo(String(formData.get("fechaVencimiento") ?? ""));
  const partidaId = String(formData.get("partidaId") ?? "").trim();
  const subcontratoId = String(formData.get("subcontratoId") ?? "").trim();
  const m = metadatos(formData);

  if (!esTipoDocumentoObra(tipo)) return { error: "Selecciona un tipo de documento válido." };
  if (titulo.length < 3) return { error: "Indica un título de al menos 3 caracteres." };
  const errorM = validarMetadatos(m);
  if (errorM) return { error: errorM };
  const errorResponsable = await validarResponsable(responsableId, ctx.obra.id);
  if (errorResponsable) return { error: errorResponsable };
  const errorCorrelacion = await validarCorrelacion(ctx.obra.id, partidaId, subcontratoId);
  if (errorCorrelacion) return { error: errorCorrelacion };

  const { archivo, error: errorArchivo } = await leerArchivo(formData);
  if (errorArchivo) return { error: errorArchivo };

  const doc = await db.$transaction(async (tx) => {
    const creado = await tx.documentoObra.create({
      data: {
        obraId: ctx.obra.id,
        tipo,
        titulo: titulo.slice(0, 180),
        descripcion: descripcion ? descripcion.slice(0, 1000) : null,
        codigo: m.codigo,
        disciplina: m.disciplina || null,
        etapa: m.etapa || null,
        fechaEmision: m.fechaEmision,
        fechaRecepcion: m.fechaRecepcion,
        responsableId: responsableId || null,
        partidaId: partidaId || null,
        subcontratoId: subcontratoId || null,
        fechaVencimiento,
        version: 1,
        revision: "0",
        vigente: true,
        sha256: archivo?.sha256 ?? null,
        fileName: archivo?.fileName ?? null,
        mimeType: archivo?.mimeType ?? null,
        sizeBytes: archivo?.bytes.length ?? null,
        fileData: archivo?.bytes ?? null,
        createdById: ctx.user.id,
      },
    });
    if (archivo) {
      await tx.documentoObraVersion.create({
        data: {
          obraId: ctx.obra.id,
          documentoId: creado.id,
          version: 1,
          revision: "0",
          fileName: archivo.fileName,
          mimeType: archivo.mimeType,
          sizeBytes: archivo.bytes.length,
          fileData: archivo.bytes,
          sha256: archivo.sha256,
          nota: "Versión original",
          createdById: ctx.user.id,
        },
      });
    }
    await tx.seguimientoDocumento.create({
      data: {
        documentoId: creado.id,
        estado: "PENDIENTE",
        nota: "Documento creado",
        version: 1,
        createdById: ctx.user.id,
      },
    });
    return creado;
  });

  await recordObraAudit(ctx, {
    action: "CREATE",
    entityType: "DocumentoObra",
    entityId: doc.id,
    summary: `Creó el documento «${doc.titulo}» (${tipo})${m.codigo ? ` con código ${m.codigo}` : ""}.`,
  });

  await sincronizarAlertas(ctx.obra.id);
  revalidatePath("/obras/documentos");
  return { ok: true, message: "Documento creado y puesto en seguimiento." };
}

/** Registra un cambio de estado validando la transición y quién puede decidir. */
export async function registrarSeguimiento(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos")) return { error: "Tu rol no permite gestionar documentación." };

  const documentoId = String(formData.get("documentoId") ?? "");
  const estado = String(formData.get("estado") ?? "");
  const nota = String(formData.get("nota") ?? "").trim();
  if (!esEstadoDocumentoObra(estado)) return { error: "Estado no válido." };
  if (esDecisionDocumento(estado) && !puedeAprobarDocumento(ctx.role)) {
    return { error: "Solo el administrador de obra puede aprobar o rechazar documentos." };
  }

  const doc = await db.documentoObra.findFirst({
    where: { id: documentoId, obraId: ctx.obra.id, deletedAt: null },
    select: { id: true, estado: true, version: true },
  });
  if (!doc) return { error: "El documento no existe en esta obra." };
  if (!puedeTransicionar(doc.estado, estado)) {
    return { error: `No se puede pasar de «${ESTADO_DOCUMENTO_LABELS[doc.estado as keyof typeof ESTADO_DOCUMENTO_LABELS] ?? doc.estado}» a «${ESTADO_DOCUMENTO_LABELS[estado]}».` };
  }
  if (doc.estado === estado && !nota) return { error: "Escribe una nota para este cambio." };

  const decide = esDecisionDocumento(estado);
  await db.$transaction(async (tx) => {
    await tx.seguimientoDocumento.create({
      data: {
        documentoId,
        estado,
        nota: nota ? nota.slice(0, 1000) : null,
        version: doc.version,
        aprobadoPorId: decide ? ctx.user.id : null,
        createdById: ctx.user.id,
      },
    });
    await tx.documentoObra.update({
      where: { id: documentoId },
      data: {
        estado,
        ...(decide ? { aprobadoById: ctx.user.id, aprobadoAt: new Date() } : {}),
      },
    });
  });

  await recordObraAudit(ctx, {
    action: "UPDATE",
    entityType: "DocumentoObra",
    entityId: documentoId,
    summary: `${decide ? "Decidió" : "Registró"} el estado «${estado}» en un documento.`,
    changes: { estado: { before: doc.estado, after: estado }, nota: nota || null },
  });

  revalidatePath(`/obras/documentos/${documentoId}`);
  await sincronizarAlertas(ctx.obra.id);
  revalidatePath("/obras/documentos");
  return { ok: true, message: "Seguimiento registrado." };
}

/**
 * Edita la ficha y, si llega archivo, crea una revisión nueva sin pisar la
 * anterior. El cambio de estado pasa por las mismas reglas de transición.
 */
export async function actualizarDocumentoObra(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos")) return { error: "Tu rol no permite editar documentación." };

  const documentoId = String(formData.get("documentoId") ?? "");
  const titulo = String(formData.get("titulo") ?? "").trim();
  const tipo = String(formData.get("tipo") ?? "");
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const responsableId = String(formData.get("responsableId") ?? "");
  const fecha = fechaCampo(String(formData.get("fechaVencimiento") ?? ""));
  const estado = String(formData.get("estado") ?? "");
  const nota = String(formData.get("nota") ?? "").trim();
  const quitarArchivo = String(formData.get("quitarArchivo") ?? "") === "true";
  const partidaId = String(formData.get("partidaId") ?? "").trim();
  const subcontratoId = String(formData.get("subcontratoId") ?? "").trim();
  const m = metadatos(formData);

  const doc = await db.documentoObra.findFirst({
    where: { id: documentoId, obraId: ctx.obra.id, deletedAt: null },
    select: { id: true, estado: true, version: true, revision: true },
  });
  if (!doc) return { error: "El documento no existe en esta obra." };
  if (titulo.length < 3) return { error: "Indica un título de al menos 3 caracteres." };
  if (!esTipoDocumentoObra(tipo)) return { error: "Selecciona un tipo de documento válido." };
  if (estado && !esEstadoDocumentoObra(estado)) return { error: "Estado no válido." };
  const errorM = validarMetadatos(m);
  if (errorM) return { error: errorM };
  const cambiaEstado = Boolean(estado) && estado !== doc.estado;
  if (cambiaEstado) {
    if (!puedeTransicionar(doc.estado, estado)) return { error: "Transición de estado no permitida." };
    if (esDecisionDocumento(estado) && !puedeAprobarDocumento(ctx.role)) {
      return { error: "Solo el administrador de obra puede aprobar o rechazar documentos." };
    }
  }
  const errorResponsable = await validarResponsable(responsableId, ctx.obra.id);
  if (errorResponsable) return { error: errorResponsable };
  const errorCorrelacion = await validarCorrelacion(ctx.obra.id, partidaId, subcontratoId);
  if (errorCorrelacion) return { error: errorCorrelacion };

  const { archivo, error: errorArchivo } = await leerArchivo(formData);
  if (errorArchivo) return { error: errorArchivo };

  const nuevaVersion = archivo ? doc.version + 1 : doc.version;
  const revision = archivo ? revisionParaVersion(nuevaVersion) : doc.revision;
  const decide = cambiaEstado && esDecisionDocumento(estado);

  await db.$transaction(async (tx) => {
    if (archivo) {
      await tx.documentoObraVersion.create({
        data: {
          obraId: ctx.obra.id,
          documentoId,
          version: nuevaVersion,
          revision,
          fileName: archivo.fileName,
          mimeType: archivo.mimeType,
          sizeBytes: archivo.bytes.length,
          fileData: archivo.bytes,
          sha256: archivo.sha256,
          nota: nota || `Revisión ${revision}`,
          createdById: ctx.user.id,
        },
      });
    }
    if (cambiaEstado) {
      await tx.seguimientoDocumento.create({
        data: {
          documentoId,
          estado,
          nota: nota
            ? nota.slice(0, 1000)
            : `Estado actualizado a «${ESTADO_DOCUMENTO_LABELS[estado as keyof typeof ESTADO_DOCUMENTO_LABELS] ?? estado}».`,
          version: nuevaVersion,
          aprobadoPorId: decide ? ctx.user.id : null,
          createdById: ctx.user.id,
        },
      });
    }
    await tx.documentoObra.update({
      where: { id: documentoId },
      data: {
        titulo: titulo.slice(0, 180),
        tipo,
        descripcion: descripcion ? descripcion.slice(0, 1000) : null,
        codigo: m.codigo,
        disciplina: m.disciplina || null,
        etapa: m.etapa || null,
        fechaEmision: m.fechaEmision,
        fechaRecepcion: m.fechaRecepcion,
        responsableId: responsableId || null,
        partidaId: partidaId || null,
        subcontratoId: subcontratoId || null,
        fechaVencimiento: fecha,
        version: nuevaVersion,
        revision,
        vigente: true,
        ...(archivo
          ? {
              fileName: archivo.fileName,
              mimeType: archivo.mimeType,
              sizeBytes: archivo.bytes.length,
              fileData: archivo.bytes,
              sha256: archivo.sha256,
              ...VISADO_LIMPIO,
            }
          : {}),
        ...(quitarArchivo && !archivo
          ? { fileName: null, mimeType: null, sizeBytes: null, fileData: null, sha256: null }
          : {}),
        ...(cambiaEstado
          ? { estado, ...(decide ? { aprobadoById: ctx.user.id, aprobadoAt: new Date() } : {}) }
          : {}),
      },
    });
  });

  await recordObraAudit(ctx, {
    action: "UPDATE",
    entityType: "DocumentoObra",
    entityId: documentoId,
    summary: `Editó un documento${archivo ? ` y subió la revisión ${revision}` : ""}.`,
    changes: { titulo, tipo, codigo: m.codigo, archivo: Boolean(archivo), quitarArchivo },
  });

  revalidatePath(`/obras/documentos/${documentoId}`);
  await sincronizarAlertas(ctx.obra.id);
  revalidatePath("/obras/documentos");
  return { ok: true, message: archivo ? `Revisión ${revision} guardada.` : "Documento actualizado." };
}

/** Sube una revisión nueva: conserva la anterior y devuelve el documento a revisión. */
export async function subirRevisionDocumento(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos")) return { error: "Tu rol no permite gestionar documentación." };

  const documentoId = String(formData.get("documentoId") ?? "");
  const nota = String(formData.get("nota") ?? "").trim();
  const doc = await db.documentoObra.findFirst({
    where: { id: documentoId, obraId: ctx.obra.id, deletedAt: null },
    select: { id: true, estado: true, version: true },
  });
  if (!doc) return { error: "El documento no existe en esta obra." };
  if (!puedeTransicionar(doc.estado, "EN_REVISION")) {
    return { error: "No se puede abrir una revisión desde el estado actual." };
  }
  const { archivo, error } = await leerArchivo(formData);
  if (error) return { error };
  if (!archivo) return { error: "Selecciona el archivo de la revisión." };

  const version = doc.version + 1;
  const revision = revisionParaVersion(version);
  await db.$transaction(async (tx) => {
    await tx.documentoObraVersion.create({
      data: {
        obraId: ctx.obra.id,
        documentoId,
        version,
        revision,
        fileName: archivo.fileName,
        mimeType: archivo.mimeType,
        sizeBytes: archivo.bytes.length,
        fileData: archivo.bytes,
        sha256: archivo.sha256,
        nota: nota || `Revisión ${revision}`,
        createdById: ctx.user.id,
      },
    });
    await tx.seguimientoDocumento.create({
      data: {
        documentoId,
        estado: "EN_REVISION",
        nota: nota || `Se subió la revisión ${revision}.`,
        version,
        createdById: ctx.user.id,
      },
    });
    await tx.documentoObra.update({
      where: { id: documentoId },
      data: {
        estado: "EN_REVISION",
        version,
        revision,
        vigente: true,
        fileName: archivo.fileName,
        mimeType: archivo.mimeType,
        sizeBytes: archivo.bytes.length,
        fileData: archivo.bytes,
        sha256: archivo.sha256,
        aprobadoById: null,
        aprobadoAt: null,
        ...VISADO_LIMPIO,
      },
    });
  });

  await recordObraAudit(ctx, {
    action: "UPDATE",
    entityType: "DocumentoObra",
    entityId: documentoId,
    summary: `Subió la revisión ${revision} de un documento (sha256 ${archivo.sha256.slice(0, 12)}).`,
  });
  revalidatePath(`/obras/documentos/${documentoId}`);
  await sincronizarAlertas(ctx.obra.id);
  revalidatePath("/obras/documentos");
  return { ok: true, message: `Revisión ${revision} subida.` };
}

/** Restaura una revisión anterior como una revisión nueva (nunca reescribe historial). */
export async function restaurarVersionDocumento(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos")) return { error: "Tu rol no permite gestionar documentación." };

  const documentoId = String(formData.get("documentoId") ?? "");
  const versionId = String(formData.get("versionId") ?? "");
  const [doc, version] = await Promise.all([
    db.documentoObra.findFirst({
      where: { id: documentoId, obraId: ctx.obra.id, deletedAt: null },
      select: { id: true, estado: true, version: true },
    }),
    db.documentoObraVersion.findFirst({
      where: { id: versionId, obraId: ctx.obra.id, documentoId },
      select: { version: true, revision: true, fileName: true, mimeType: true, sizeBytes: true, fileData: true, sha256: true },
    }),
  ]);
  if (!doc || !version) return { error: "La revisión no existe en esta obra." };
  if (!puedeTransicionar(doc.estado, "EN_REVISION")) {
    return { error: "No se puede restaurar una revisión desde el estado actual." };
  }

  const nuevaVersion = doc.version + 1;
  const revision = revisionParaVersion(nuevaVersion);
  const bytes = new Uint8Array(version.fileData);
  await db.$transaction(async (tx) => {
    await tx.documentoObraVersion.create({
      data: {
        obraId: ctx.obra.id,
        documentoId,
        version: nuevaVersion,
        revision,
        fileName: version.fileName,
        mimeType: version.mimeType,
        sizeBytes: version.sizeBytes,
        fileData: bytes,
        sha256: version.sha256,
        nota: `Restaurada la revisión ${version.revision}.`,
        createdById: ctx.user.id,
      },
    });
    await tx.seguimientoDocumento.create({
      data: {
        documentoId,
        estado: "EN_REVISION",
        nota: `Restaurada la revisión ${version.revision} como ${revision}.`,
        version: nuevaVersion,
        createdById: ctx.user.id,
      },
    });
    await tx.documentoObra.update({
      where: { id: documentoId },
      data: {
        estado: "EN_REVISION",
        version: nuevaVersion,
        revision,
        vigente: true,
        fileName: version.fileName,
        mimeType: version.mimeType,
        sizeBytes: version.sizeBytes,
        fileData: bytes,
        sha256: version.sha256,
        aprobadoById: null,
        aprobadoAt: null,
        ...VISADO_LIMPIO,
      },
    });
  });

  await recordObraAudit(ctx, {
    action: "UPDATE",
    entityType: "DocumentoObra",
    entityId: documentoId,
    summary: `Restauró la revisión ${version.revision} como ${revision}.`,
  });
  revalidatePath(`/obras/documentos/${documentoId}`);
  await sincronizarAlertas(ctx.obra.id);
  revalidatePath("/obras/documentos");
  return { ok: true, message: `Revisión ${version.revision} restaurada como ${revision}.` };
}

/**
 * Visa la revisión vigente. El hash liga la firma al archivo, a la versión y a
 * la persona: si el archivo cambia, el visado se limpia y hay que visar de nuevo.
 */
export async function visarDocumentoObra(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos") || !puedeVisarDocumento(ctx.role)) {
    return { error: "Solo la dirección de obra puede visar documentos." };
  }

  const documentoId = String(formData.get("documentoId") ?? "");
  const nota = String(formData.get("nota") ?? "").trim();
  const confirmado = String(formData.get("declaracion") ?? "") === "1";
  if (!confirmado) return { error: "Confirma que visas el documento." };

  const doc = await db.documentoObra.findFirst({
    where: { id: documentoId, obraId: ctx.obra.id, deletedAt: null },
    select: {
      id: true, titulo: true, estado: true, version: true, sha256: true,
      visadoAt: true, visadoHash: true,
    },
  });
  if (!doc) return { error: "El documento no existe en esta obra." };
  if (doc.estado !== "APROBADO") return { error: "Solo se puede visar un documento aprobado." };
  if (!doc.sha256) return { error: "El documento no tiene archivo para visar." };
  if (doc.visadoAt && doc.visadoHash === doc.sha256) {
    return { error: "Esta revisión ya está visada." };
  }

  const visadoAt = new Date();
  const visadoHash = createHash("sha256")
    .update(`${doc.sha256}|${doc.id}|${doc.version}|${ctx.user.id}|${visadoAt.toISOString()}`)
    .digest("hex");

  await db.$transaction(async (tx) => {
    await tx.seguimientoDocumento.create({
      data: {
        documentoId,
        estado: "VISADO",
        nota: nota || `Visado por ${ctx.user.name}.`,
        version: doc.version,
        createdById: ctx.user.id,
      },
    });
    await tx.documentoObra.update({
      where: { id: documentoId },
      data: {
        estado: "VISADO",
        visadoById: ctx.user.id,
        visadoAt,
        visadoNota: nota ? nota.slice(0, 1000) : null,
        visadoVersion: doc.version,
        visadoHash,
      },
    });
  });

  await recordObraAudit(ctx, {
    action: "UPDATE",
    entityType: "DocumentoObra",
    entityId: documentoId,
    summary: `Visó la revisión ${doc.version} de «${doc.titulo}» (${visadoHash.slice(0, 12)}).`,
  });
  await sincronizarAlertas(ctx.obra.id);
  revalidatePath(`/obras/documentos/${documentoId}`);
  revalidatePath("/obras/documentos");
  return { ok: true, message: "Documento visado." };
}

/** Borrado lógico: el documento va a la papelera con su historial y revisiones. */
export async function eliminarDocumentoObra(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos")) return { error: "Tu rol no permite eliminar documentación." };

  const documentoId = String(formData.get("documentoId") ?? "");
  if (!documentoId) return { error: "No se indicó el documento." };
  const motivo = String(formData.get("motivo") ?? "").trim().slice(0, 300);

  const doc = await db.documentoObra.findFirst({
    where: { id: documentoId, obraId: ctx.obra.id, deletedAt: null },
    select: { titulo: true },
  });
  if (!doc) return { error: "El documento no existe en esta obra." };

  await db.documentoObra.update({
    where: { id: documentoId },
    data: { deletedAt: new Date(), deletedById: ctx.user.id, deleteReason: motivo || null },
  });

  await recordObraAudit(ctx, {
    action: "DELETE",
    entityType: "DocumentoObra",
    entityId: documentoId,
    summary: `Movió el documento «${doc.titulo}» a la papelera${motivo ? `: ${motivo}` : ""}.`,
  });

  await sincronizarAlertas(ctx.obra.id);
  revalidatePath("/obras/documentos");
  revalidatePath("/obras/documentos/papelera");
  revalidatePath(`/obras/documentos/${documentoId}`);
  return { ok: true, message: `Documento «${doc.titulo}» movido a la papelera.` };
}

/** Recupera un documento de la papelera con todo su historial. */
export async function restaurarDocumentoObra(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!obraCanWrite(ctx, "documentos")) return { error: "Tu rol no permite restaurar documentación." };

  const documentoId = String(formData.get("documentoId") ?? "");
  const doc = await db.documentoObra.findFirst({
    where: { id: documentoId, obraId: ctx.obra.id, deletedAt: { not: null } },
    select: { titulo: true },
  });
  if (!doc) return { error: "El documento no está en la papelera de esta obra." };

  await db.documentoObra.update({
    where: { id: documentoId },
    data: { deletedAt: null, deletedById: null, deleteReason: null },
  });
  await recordObraAudit(ctx, {
    action: "UPDATE",
    entityType: "DocumentoObra",
    entityId: documentoId,
    summary: `Restauró el documento «${doc.titulo}» desde la papelera.`,
  });
  await sincronizarAlertas(ctx.obra.id);
  revalidatePath("/obras/documentos");
  revalidatePath("/obras/documentos/papelera");
  return { ok: true, message: `Documento «${doc.titulo}» restaurado.` };
}

/** Depuración definitiva de lo que lleva más de 90 días en la papelera. */
export async function purgarDocumentosObra(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("documentos");
  if (!puedeAprobarDocumento(ctx.role)) {
    return { error: "Solo la dirección de obra puede depurar la papelera." };
  }
  const confirmado = String(formData.get("confirmacion") ?? "") === "DEPURAR";
  if (!confirmado) return { error: "Escribe DEPURAR para confirmar el borrado definitivo." };

  const limite = new Date(Date.now() - RETENCION_DOCUMENTOS_DIAS * 86_400_000);
  const borrados = await db.documentoObra.deleteMany({
    where: { obraId: ctx.obra.id, deletedAt: { lt: limite } },
  });
  await recordObraAudit(ctx, {
    action: "DELETE",
    entityType: "DocumentoObra",
    entityId: ctx.obra.id,
    summary: `Depuró ${borrados.count} documento(s) con más de ${RETENCION_DOCUMENTOS_DIAS} días en la papelera.`,
  });
  revalidatePath("/obras/documentos/papelera");
  return { ok: true, message: `Se depuraron ${borrados.count} documento(s).` };
}
