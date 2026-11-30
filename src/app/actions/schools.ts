"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { EvaluationType, GradeStatus, GradingPeriodType } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { parsearFechaCalendario } from "@/lib/school-grades";
import {
  requireSchoolContext,
  schoolCanWrite,
  SCHOOL_COOKIE,
  visibleSchools,
} from "@/lib/school-auth";
import { invalidarFirmas } from "@/lib/school-signatures";
import {
  docenteDeUsuario,
  puedeCalificarEnAsignatura,
  puedeRegistrarEnClase,
} from "@/lib/school-team";

export type AttendanceFormState = { error?: string; ok?: boolean } | undefined;

const ESTADOS = ["PRESENT", "ABSENT", "LATE", "JUSTIFIED", "EXCUSED"] as const;

/** Cambia el colegio abierto (la cookie del módulo Colegios). */
export async function switchSchool(schoolId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // El superadmin ve todos los colegios de la organización sin memberships;
  // los demás solo pueden abrir los que su membresía habilita.
  const accesibles = await visibleSchools(user);
  if (!accesibles.some((school) => school.id === schoolId)) redirect("/colegios");

  const cookieStore = await cookies();
  cookieStore.set(SCHOOL_COOKIE, schoolId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });

  redirect("/colegios");
}

/**
 * Registra la asistencia de una clase.
 *
 * Cada registro guarda QUIÉN lo registró y CUÁNDO: la Circular N°30 pide
 * trazabilidad de cada dato del libro (quién, cuándo y las correcciones).
 */
export async function saveAttendance(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("asistencia");
  if (!schoolCanWrite(ctx, "asistencia")) {
    return { error: "Tu rol no permite registrar asistencia." };
  }

  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return { error: "Falta la clase." };

  const sesion = await db.classSession.findFirst({
    where: { id: sessionId, schoolId: ctx.school.id },
    select: { id: true, courseId: true, subjectId: true },
  });
  if (!sesion) return { error: "Esa clase no es de este colegio." };

  // El alcance: el docente solo marca la asistencia de SUS clases. La
  // dirección, la UTP y el funcionario que cubre reemplazos escriben en
  // cualquier clase del colegio.
  if (!(await puedeRegistrarEnClase(ctx, sesion.courseId, sesion.subjectId))) {
    return { error: "Esa clase no es de una asignatura tuya." };
  }

  // Solo se puede marcar a quien está matriculado en el curso.
  const matriculados = await db.enrollment.findMany({
    where: { courseId: sesion.courseId, status: "ACTIVE" },
    select: { studentId: true },
  });
  const idsPermitidos = new Set(matriculados.map((m) => m.studentId));

  const estados = formData.getAll("estado");
  const ids = formData.getAll("studentId");

  if (ids.length === 0) return { error: "No hay alumnos marcados." };

  // La validación va antes de escribir: si un alumno no está matriculado o un
  // estado no existe, nada se guarda.
  for (const [i, studentIdRaw] of ids.entries()) {
    const student = String(studentIdRaw);
    if (!idsPermitidos.has(student)) {
      return { error: "Uno de los alumnos no está matriculado en el curso." };
    }
    const estado = String(estados[i] ?? "PRESENT");
    if (!ESTADOS.includes(estado as (typeof ESTADOS)[number])) {
      return { error: "Estado de asistencia inválido." };
    }
  }

  // Toda la hoja en una sola transacción: si algo falla a mitad del bucle no
  // queda la clase marcada a medias (y la firma que aún cubría las filas
  // viejas dejaría de decir la verdad sin invalidarse).
  await db.$transaction(
    Array.from(ids.entries()).map(([i, studentIdRaw]) => {
      const student = String(studentIdRaw);
      const estado = String(estados[i] ?? "PRESENT") as (typeof ESTADOS)[number];
      const nota = String(formData.getAll("nota")[i] ?? "").trim();
      const justificacion = String(formData.getAll("justificacion")[i] ?? "").trim();
      return db.attendanceRecord.upsert({
        where: { sessionId_studentId: { sessionId, studentId: student } },
        update: {
          status: estado,
          justificationNote: justificacion || null,
          recordedById: ctx.user.id,
          recordedAt: new Date(),
        },
        create: {
          sessionId,
          studentId: student,
          status: estado,
          justificationNote: justificacion || null,
          recordedById: ctx.user.id,
        },
      });
    }),
  );

  // Si la asistencia cambia, la firma deja de ser cierta: nadie firma un
  // registro que no vio. Se borra antes de revalidar la pantalla.
  await invalidarFirmas([sessionId]);

  revalidatePath("/colegios/asistencia");
  revalidatePath("/colegios/estudiantes");
  // El panel muestra la cobertura de asistencia de las clases de hoy.
  revalidatePath("/colegios");
  return { ok: true };
}

/**
 * Crea (o reutiliza) la clase de un curso y asignatura en una fecha, y guarda
 * el registro de la clase: contenidos, actividades y objetivos (el leccionario
 * que la Circular N°30 exige).
 */
export async function saveClassSession(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("asistencia");
  if (!schoolCanWrite(ctx, "asistencia")) {
    return { error: "Tu rol no permite registrar clases." };
  }

  const courseId = String(formData.get("courseId") ?? "").trim();
  const subjectId = String(formData.get("subjectId") ?? "").trim();
  const teacherId = String(formData.get("teacherId") ?? "").trim();
  const fecha = String(formData.get("date") ?? "").trim();
  const periodo = String(formData.get("period") ?? "").trim();

  if (!courseId || !subjectId || !teacherId || !fecha) {
    return { error: "Revisa los datos de la clase." };
  }

  const [curso, asignatura, docente] = await Promise.all([
    db.course.findFirst({ where: { id: courseId, schoolId: ctx.school.id }, select: { id: true } }),
    db.subject.findFirst({ where: { id: subjectId, schoolId: ctx.school.id }, select: { id: true } }),
    db.teacher.findFirst({ where: { id: teacherId, schoolId: ctx.school.id }, select: { id: true } }),
  ]);
  if (!curso || !asignatura || !docente) {
    return { error: "Curso, asignatura o docente no válidos para este colegio." };
  }

  // El alcance: el docente registra SUS clases, no las de otro. La dirección y
  // la UTP sí pueden registrar la clase de un reemplazo.
  if (!(await puedeRegistrarEnClase(ctx, courseId, subjectId))) {
    return { error: "Esa asignatura no es tuya." };
  }
  if (ctx.role === "TEACHER") {
    const propio = await docenteDeUsuario(ctx.user.id, ctx.school.id);
    if (!propio || propio.id !== docente.id) {
      return { error: "Registra la clase a tu nombre." };
    }
  }

  const date = new Date(`${fecha}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return { error: "La fecha no es válida." };

  const guardada = await db.classSession.upsert({
    where: {
      courseId_subjectId_date_period: {
        courseId,
        subjectId,
        date,
        period: periodo ? Number(periodo) : 1,
      },
    },
    update: {
      teacherId,
      startTime: String(formData.get("startTime") ?? "").trim() || null,
      endTime: String(formData.get("endTime") ?? "").trim() || null,
      contents: String(formData.get("contents") ?? "").trim() || null,
      activities: String(formData.get("activities") ?? "").trim() || null,
      objectives: String(formData.get("objectives") ?? "").trim() || null,
      // `recordedById` NO se toca: la clase la registró el docente que la
      // dictó, y es el que puede firmarla. Si la UTP corrige un contenido,
      // sigue siendo la clase de ese docente (la corrección se ve en
      // `updatedAt`).
    },
    create: {
      schoolId: ctx.school.id,
      courseId,
      subjectId,
      teacherId,
      date,
      period: periodo ? Number(periodo) : 1,
      startTime: String(formData.get("startTime") ?? "").trim() || null,
      endTime: String(formData.get("endTime") ?? "").trim() || null,
      contents: String(formData.get("contents") ?? "").trim() || null,
      activities: String(formData.get("activities") ?? "").trim() || null,
      objectives: String(formData.get("objectives") ?? "").trim() || null,
      recordedById: ctx.user.id,
    },
    select: { id: true },
  });

  // El registro de la clase cambió: la firma que tuviera deja de ser cierta.
  await invalidarFirmas([guardada.id]);

  revalidatePath("/colegios/asistencia");
  // El panel muestra las clases de hoy con su cobertura.
  revalidatePath("/colegios");
  return { ok: true };
}

/** Crea un alumno y lo matricula en un curso. */
export async function createStudent(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("estudiantes");
  if (!schoolCanWrite(ctx, "estudiantes")) {
    return { error: "Tu rol no permite registrar alumnos." };
  }

  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const courseId = String(formData.get("courseId") ?? "").trim();
  const rut = String(formData.get("rut") ?? "").trim();

  if (firstName.length < 1 || lastName.length < 1) {
    return { error: "El nombre y el apellido del alumno son obligatorios." };
  }
  if (!courseId) return { error: "Elige el curso." };

  const curso = await db.course.findFirst({
    where: { id: courseId, schoolId: ctx.school.id },
    select: { id: true },
  });
  if (!curso) return { error: "Ese curso no es de este colegio." };

  const student = await db.student.create({
    data: {
      schoolId: ctx.school.id,
      firstName,
      lastName,
      rut: rut || null,
    },
    select: { id: true },
  });

  await db.enrollment.create({
    data: { courseId, studentId: student.id, status: "ACTIVE" },
  });

  revalidatePath("/colegios/estudiantes");
  revalidatePath("/colegios/asistencia");
  return { ok: true };
}

/**
 * Crea un curso del colegio.
 */
export async function createCourse(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("cursos");
  if (!schoolCanWrite(ctx, "cursos")) {
    return { error: "Tu rol no permite crear cursos." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const year = Number(formData.get("year") ?? new Date().getFullYear());
  const level = String(formData.get("level") ?? "BASICA");
  const section = String(formData.get("section") ?? "").trim();

  if (name.length < 1) return { error: "El nombre del curso es obligatorio." };
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    return { error: "El año escolar no es válido." };
  }
  if (!["PARVULARIA", "PREBASICA", "BASICA", "MEDIA", "TECNICO"].includes(level)) {
    return { error: "El nivel no es válido." };
  }

  await db.course.create({
    data: {
      schoolId: ctx.school.id,
      name,
      year,
      level: level as "PARVULARIA" | "PREBASICA" | "BASICA" | "MEDIA" | "TECNICO",
      section: section || null,
    },
  });

  revalidatePath("/colegios/cursos");
  revalidatePath("/colegios");
  return { ok: true };
}

/** Crea un docente del colegio. */
export async function createTeacher(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("docentes");
  if (!schoolCanWrite(ctx, "docentes")) {
    return { error: "Tu rol no permite crear docentes." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const rut = String(formData.get("rut") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();

  if (name.length < 1) return { error: "El nombre del docente es obligatorio." };
  if (email && !email.includes("@")) return { error: "El correo no parece válido." };

  await db.teacher.create({
    data: {
      schoolId: ctx.school.id,
      name,
      rut: rut || null,
      email: email || null,
      phone: phone || null,
    },
  });

  revalidatePath("/colegios/docentes");
  revalidatePath("/colegios/cursos");
  return { ok: true };
}

/** Crea una asignatura del colegio. */
export async function createSubject(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("cursos");
  if (!schoolCanWrite(ctx, "cursos")) {
    return { error: "Tu rol no permite crear asignaturas." };
  }

  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const name = String(formData.get("name") ?? "").trim();

  if (code.length < 1) return { error: "El código de la asignatura es obligatorio." };
  if (name.length < 1) return { error: "El nombre de la asignatura es obligatorio." };

  const repetida = await db.subject.findFirst({
    where: { schoolId: ctx.school.id, code },
    select: { id: true },
  });
  if (repetida) return { error: `Ya existe una asignatura con el código ${code}.` };

  await db.subject.create({
    data: { schoolId: ctx.school.id, code, name },
  });

  revalidatePath("/colegios/cursos");
  revalidatePath("/colegios/asistencia");
  return { ok: true };
}

/**
 * Asigna una asignatura a un curso, con su docente.
 *
 * Sin esto el curso no tiene plan: no se puede dictar una clase de esa
 * asignatura ni calificar en ella.
 */
export async function assignSubject(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("cursos");
  if (!schoolCanWrite(ctx, "cursos")) {
    return { error: "Tu rol no puede asignar asignaturas." };
  }

  const courseId = String(formData.get("courseId") ?? "").trim();
  const subjectId = String(formData.get("subjectId") ?? "").trim();
  const teacherId = String(formData.get("teacherId") ?? "").trim();
  const weeklyHours = Number(formData.get("weeklyHours") ?? 0);

  if (!courseId || !subjectId || !teacherId) {
    return { error: "Elige el curso, la asignatura y el docente." };
  }
  if (!Number.isFinite(weeklyHours) || weeklyHours < 0 || weeklyHours > 40) {
    return { error: "Las horas semanales van de 0 a 40." };
  }

  const [curso, asignatura, docente] = await Promise.all([
    db.course.findFirst({ where: { id: courseId, schoolId: ctx.school.id }, select: { id: true } }),
    db.subject.findFirst({ where: { id: subjectId, schoolId: ctx.school.id }, select: { id: true } }),
    db.teacher.findFirst({ where: { id: teacherId, schoolId: ctx.school.id }, select: { id: true } }),
  ]);
  if (!curso || !asignatura || !docente) {
    return { error: "El curso, la asignatura o el docente no son de este colegio." };
  }

  await db.teachingAssignment.upsert({
    where: { courseId_subjectId: { courseId, subjectId } },
    create: { courseId, subjectId, teacherId, weeklyHours: Math.round(weeklyHours) },
    update: { teacherId, weeklyHours: Math.round(weeklyHours) },
  });

  revalidatePath("/colegios/cursos");
  revalidatePath("/colegios/asistencia");
  revalidatePath("/colegios/calificaciones");
  return { ok: true };
}

/** Quita la asignación de una asignatura a un curso. */
export async function removeAssignment(
  _prev: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const ctx = await requireSchoolContext("cursos");
  if (!schoolCanWrite(ctx, "cursos")) {
    return { error: "Tu rol no puede modificar el plan." };
  }

  const id = String(formData.get("assignmentId") ?? "").trim();
  if (!id) return { error: "Falta la asignación." };

  const eliminada = await db.teachingAssignment.deleteMany({
    where: { id, course: { schoolId: ctx.school.id } },
  });
  if (eliminada.count === 0) return { error: "Esa asignación no es de este colegio." };

  revalidatePath("/colegios/cursos");
  return { ok: true };
}

/** Marca (o no) si una asignatura incide en el promedio final (Art. 7). */
export async function toggleSubjectPromotion(
  _prev: GradesFormState,
  formData: FormData,
): Promise<GradesFormState> {
  const ctx = await requireSchoolContext("calificaciones");
  if (!schoolCanWrite(ctx, "calificaciones")) {
    return { error: "Tu rol no puede modificar las asignaturas." };
  }

  const subjectId = String(formData.get("subjectId") ?? "").trim();
  if (!subjectId) return { error: "Falta la asignatura." };

  const incide = formData.get("countsForPromotion") === "on";
  const actualizado = await db.subject.updateMany({
    where: { id: subjectId, schoolId: ctx.school.id },
    data: { countsForPromotion: incide },
  });
  if (actualizado.count === 0) return { error: "Esa asignatura no es de este colegio." };

  revalidatePath("/colegios/calificaciones");
  revalidatePath("/colegios/promocion");
  revalidatePath("/colegios/cursos");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Calificaciones y promoción (Decreto 67/2018)
// ---------------------------------------------------------------------------

export type GradesFormState = { error?: string; ok?: boolean } | undefined;

/**
 * Guarda las notas de una evaluación.
 *
 * Cada nota queda con QUIÉN la puso y CUÁNDO: la Circular N°30 pide
 * trazabilidad de cada dato que el colegio registra.
 */
export async function saveGrades(
  _prev: GradesFormState,
  formData: FormData,
): Promise<GradesFormState> {
  const ctx = await requireSchoolContext("calificaciones");
  if (!schoolCanWrite(ctx, "calificaciones")) {
    return { error: "Tu rol no permite registrar calificaciones." };
  }

  const evaluationId = String(formData.get("evaluationId") ?? "").trim();
  if (!evaluationId) return { error: "Falta la evaluación." };

  const evaluacion = await db.evaluation.findFirst({
    where: { id: evaluationId, schoolId: ctx.school.id },
    select: { id: true, courseId: true, subjectId: true },
  });
  if (!evaluacion) return { error: "Esa evaluación no es de este colegio." };

  // El alcance: el docente califica SUS asignaturas. Sin este corte, un
  // docente podía abrir el curso de otro y calificar a sus alumnos.
  if (!(await puedeCalificarEnAsignatura(ctx, evaluacion.courseId, evaluacion.subjectId))) {
    return { error: "Esa asignatura no es tuya." };
  }

  // Solo se califica a quien está matriculado en el curso.
  const matriculados = await db.enrollment.findMany({
    where: { courseId: evaluacion.courseId, status: "ACTIVE" },
    select: { studentId: true },
  });
  const permitidos = new Set(matriculados.map((m) => m.studentId));

  const ids = formData.getAll("studentId").map(String);
  const notas = formData.getAll("nota").map(String);
  const estados = formData.getAll("estado").map(String);

  const registros: { studentId: string; value: number | null; status: GradeStatus }[] = [];

  for (let i = 0; i < ids.length; i++) {
    const studentId = ids[i];
    if (!permitidos.has(studentId)) continue;

    const estadoCrudo = (estados[i] ?? "PENDIENTE").toUpperCase();
    if (estadoCrudo === "EXENTO") {
      registros.push({ studentId, value: null, status: "EXENTO" });
      continue;
    }
    if (estadoCrudo !== "GRADED") {
      registros.push({ studentId, value: null, status: "PENDIENTE" });
      continue;
    }

    const notaCruda = (notas[i] ?? "").trim().replace(",", ".");
    if (notaCruda === "") {
      return { error: "Una calificación quedó marcada como puesta pero sin nota." };
    }
    const nota = Number(notaCruda);
    if (!Number.isFinite(nota)) return { error: "Hay una nota que no es un número." };
    // Escala 1.0 a 7.0 (Art. 8 del Decreto 67/2018), con un decimal.
    if (nota < 1 || nota > 7) return { error: "Las notas van de 1.0 a 7.0." };
    registros.push({ studentId, value: Math.round(nota * 10) / 10, status: "GRADED" });
  }

  if (registros.length === 0) return { error: "No hay alumnos que calificar." };

  // La hoja es la fuente de verdad de esa evaluación: lo que viene se guarda,
  // nota por nota, con su estado. Cada cambio se registra en GradeChange para
  // trazabilidad (Circular N°30).
  const existentes = await db.grade.findMany({
    where: { evaluationId },
    select: { studentId: true, value: true, status: true },
  });
  const existentesMap = new Map(
    existentes.map((e) => [e.studentId, { value: e.value, status: e.status }]),
  );

  const cambios: Array<{
    evaluationId: string;
    studentId: string;
    previousValue: number | null;
    newValue: number | null;
    previousStatus: GradeStatus;
    newStatus: GradeStatus;
    changedById: string;
  }> = [];

  const upserts = registros.map((r) => {
    const existente = existentesMap.get(r.studentId);

    // Si ya existía y cambió algo, registrar en GradeChange.
    if (existente) {
      const valorCambio =
        existente.value !== r.value || existente.status !== r.status;
      if (valorCambio) {
        cambios.push({
          evaluationId,
          studentId: r.studentId,
          previousValue: existente.value,
          newValue: r.value,
          previousStatus: existente.status,
          newStatus: r.status,
          changedById: ctx.user.id,
        });
      }
    }

    return db.grade.upsert({
      where: { evaluationId_studentId: { evaluationId, studentId: r.studentId } },
      create: {
        evaluationId,
        studentId: r.studentId,
        value: r.value,
        status: r.status,
        recordedById: ctx.user.id,
      },
      update: {
        value: r.value,
        status: r.status,
        recordedById: ctx.user.id,
        recordedAt: new Date(),
      },
    });
  });

  // Notas y trazabilidad en la MISMA transacción: Circular N°30 exige que
  // toda nota modificada tenga su registro de quién y cuándo la cambió.
  await db.$transaction([
    ...upserts,
    ...cambios.map((cambio) => db.gradeChange.create({ data: cambio })),
  ]);

  revalidatePath("/colegios/calificaciones");
  revalidatePath("/colegios/promocion");
  return { ok: true };
}

/** Crea una evaluación en un curso, asignatura y período. */
export async function createEvaluation(
  _prev: GradesFormState,
  formData: FormData,
): Promise<GradesFormState> {
  const ctx = await requireSchoolContext("calificaciones");
  if (!schoolCanWrite(ctx, "calificaciones")) {
    return { error: "Tu rol no permite crear evaluaciones." };
  }

  const courseId = String(formData.get("courseId") ?? "").trim();
  const subjectId = String(formData.get("subjectId") ?? "").trim();
  const periodId = String(formData.get("periodId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("type") ?? "PRUEBA");
  const dateCruda = String(formData.get("date") ?? "").trim();
  const weight = Number(formData.get("weight") ?? 0);
  const isFinal = formData.get("isFinal") === "on";

  if (!courseId || !subjectId || !periodId) {
    return { error: "Falta el curso, la asignatura o el período." };
  }
  if (name.length < 1) return { error: "El nombre de la evaluación es obligatorio." };

  const [curso, asignatura, periodo] = await Promise.all([
    db.course.findFirst({ where: { id: courseId, schoolId: ctx.school.id }, select: { id: true } }),
    db.subject.findFirst({ where: { id: subjectId, schoolId: ctx.school.id }, select: { id: true } }),
    db.gradingPeriod.findFirst({ where: { id: periodId, schoolId: ctx.school.id }, select: { id: true } }),
  ]);
  if (!curso || !asignatura || !periodo) {
    return { error: "El curso, la asignatura o el período no son de este colegio." };
  }

  // El alcance: el docente crea evaluaciones en SUS asignaturas.
  if (!(await puedeCalificarEnAsignatura(ctx, courseId, subjectId))) {
    return { error: "Esa asignatura no es tuya." };
  }

  if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
    return { error: "La ponderación va de 0 a 100." };
  }
  // Art. 18 h) del Decreto 67/2018: la evaluación final no puede pesar más
  // del 30% del período.
  if (isFinal && weight > 30) {
    return { error: "La evaluación final no puede pesar más del 30% del período." };
  }

  // Las fechas son de calendario, sin hora: se guardan al mediodía UTC para
  // que ningún cambio de zona horaria las corra de día. Se acepta DD-MM-AAAA
  // (formato visual chileno) y, si falta el año, se usa el año en curso.
  const date = dateCruda ? parsearFechaCalendario(dateCruda) : new Date();
  if (!date || Number.isNaN(date.getTime())) return { error: "La fecha no es válida." };

  await db.evaluation.create({
    data: {
      schoolId: ctx.school.id,
      courseId,
      subjectId,
      periodId,
      name,
      type: type as EvaluationType,
      date,
      weight: Math.round(weight),
      isFinal,
    },
  });

  revalidatePath("/colegios/calificaciones");
  return { ok: true };
}

/** Elimina una evaluación y sus notas. */
export async function deleteEvaluation(
  _prev: GradesFormState,
  formData: FormData,
): Promise<GradesFormState> {
  const ctx = await requireSchoolContext("calificaciones");
  if (!schoolCanWrite(ctx, "calificaciones")) {
    return { error: "Tu rol no permite eliminar evaluaciones." };
  }

  const id = String(formData.get("evaluationId") ?? "").trim();
  if (!id) return { error: "Falta la evaluación." };

  const evaluacion = await db.evaluation.findFirst({
    where: { id, schoolId: ctx.school.id },
    select: { id: true, courseId: true, subjectId: true },
  });
  if (!evaluacion) return { error: "Esa evaluación no es de este colegio." };

  // El alcance: borrar una evaluación es escribir en esa asignatura.
  if (!(await puedeCalificarEnAsignatura(ctx, evaluacion.courseId, evaluacion.subjectId))) {
    return { error: "Esa asignatura no es tuya." };
  }

  await db.evaluation.delete({ where: { id: evaluacion.id } });

  revalidatePath("/colegios/calificaciones");
  revalidatePath("/colegios/promocion");
  return { ok: true };
}

/** Crea un período de evaluación (semestre o trimestre) del colegio. */
export async function createGradingPeriod(
  _prev: GradesFormState,
  formData: FormData,
): Promise<GradesFormState> {
  const ctx = await requireSchoolContext("calificaciones");
  if (!schoolCanWrite(ctx, "calificaciones")) {
    return { error: "Tu rol no puede modificar los períodos de evaluación." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("type") ?? "SEMESTRE");
  const startDate = String(formData.get("startDate") ?? "").trim();
  const endDate = String(formData.get("endDate") ?? "").trim();
  const weight = Number(formData.get("weight") ?? 0);
  const order = Number(formData.get("order") ?? 0);

  if (name.length < 1) return { error: "El nombre del período es obligatorio." };
  if (!["SEMESTRE", "TRIMESTRE"].includes(type)) return { error: "El tipo de período no es válido." };
  if (!startDate || !endDate) return { error: "El período necesita fechas de inicio y término." };
  if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
    return { error: "La ponderación del período va de 0 a 100." };
  }

  const inicio = parsearFechaCalendario(startDate);
  const termino = parsearFechaCalendario(endDate);
  if (!inicio || !termino) {
    return { error: "Las fechas del período no son válidas." };
  }
  if (termino < inicio) return { error: "El período termina antes de empezar." };

  const orden = Number.isFinite(order) && order > 0 ? Math.round(order) : undefined;

  await db.gradingPeriod.create({
    data: {
      schoolId: ctx.school.id,
      name,
      type: type as GradingPeriodType,
      startDate: inicio,
      endDate: termino,
      weight: Math.round(weight),
      ...(orden ? { order: orden } : {}),
    },
  });

  revalidatePath("/colegios/calificaciones");
  revalidatePath("/colegios/promocion");
  return { ok: true };
}
