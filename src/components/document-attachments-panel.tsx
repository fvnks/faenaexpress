"use client";

import { useActionState } from "react";

import {
  deleteDocumentAttachment,
  uploadDocumentAttachment,
  type AttachmentState,
} from "@/app/actions/attachments";
import { SubmitButton } from "@/components/submit-button";
import { cardClass, controlClass, dangerButtonClass, labelClass } from "@/lib/ui";

export type AttachmentInfo = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: string;
};

export function DocumentAttachmentsPanel({
  kind,
  documentId,
  attachments,
  canWrite,
}: {
  kind: "venta" | "compra";
  documentId: string;
  attachments: AttachmentInfo[];
  canWrite: boolean;
}) {
  const [state, action] = useActionState<AttachmentState, FormData>(
    uploadDocumentAttachment,
    undefined,
  );

  return (
    <section className={cardClass + " p-5"}>
      <h2 className="text-sm font-semibold">Archivos adjuntos</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        XML, PDF o imágenes del documento. Hasta 5 MB por archivo.
      </p>

      {attachments.length > 0 ? (
        <ul className="mt-4 divide-y divide-border">
          {attachments.map((adjunto) => (
            <li key={adjunto.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{adjunto.fileName}</p>
                <p className="text-xs text-muted-foreground">
                  {Math.max(1, Math.round(adjunto.sizeBytes / 1024))} KB · {adjunto.uploadedBy} · {adjunto.createdAt}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/facturas/adjuntos/${adjunto.id}`}
                  download={adjunto.fileName}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Descargar
                </a>
                {canWrite ? (
                  <form action={deleteDocumentAttachment}>
                    <input type="hidden" name="kind" value={kind} />
                    <input type="hidden" name="id" value={adjunto.id} />
                    <input type="hidden" name="documentId" value={documentId} />
                    <button type="submit" className={dangerButtonClass + " px-2 py-1 text-xs"}>
                      Quitar
                    </button>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Todavía no hay archivos adjuntos.</p>
      )}

      {canWrite ? (
        <form action={action} encType="multipart/form-data" className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="documentId" value={documentId} />
          <label htmlFor={`adjunto-${documentId}`} className={labelClass}>
            Subir archivo
          </label>
          <input
            id={`adjunto-${documentId}`}
            name="file"
            type="file"
            accept=".pdf,.xml,.png,.jpg,.jpeg,application/pdf,text/xml,application/xml,image/png,image/jpeg"
            required
            className={controlClass}
          />
          {state?.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
          {state?.ok ? <p role="status" className="text-sm text-success">Archivo adjuntado.</p> : null}
          <SubmitButton pendingLabel="Subiendo…" className="self-start">
            Adjuntar
          </SubmitButton>
        </form>
      ) : null}
    </section>
  );
}
