"use client";

import { useActionState, useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { saveGrades, type GradesFormState } from "@/app/actions/schools";
import { SubmitButton } from "@/components/submit-button";

type Alumno = {
  id: string;
  nombre: string;
  valor: number | null;
  estado: string;
};


export function GradeSheetMobile({
  evaluationId,
  evaluationName,
  weight,
  alumnos,
}: {
  evaluationId: string;
  evaluationName: string;
  weight: number;
  alumnos: Alumno[];
}) {
  const [state, action] = useActionState<GradesFormState, FormData>(
    saveGrades,
    undefined,
  );
  const form = useRef<HTMLFormElement>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  // Estado local: estudiante -> { valor, estado }
  const [notas, setNotas] = useState<Map<string, { valor: number | null; estado: string }>>(() =>
    new Map(
      alumnos.map((a) => [
        a.id,
        { valor: a.valor, estado: a.valor == null ? "PENDIENTE" : "GRADED" },
      ]),
    ),
  );

  useEffect(() => {
    if (state?.ok) {
      toast.success("Notas guardadas");
      if (form.current) form.current.reset();
    }
  }, [state]);

  const setValor = (studentId: string, valor: number | null) => {
    setNotas((prev) => {
      const next = new Map(prev);
      next.set(studentId, {
        valor,
        estado: valor == null ? "PENDIENTE" : "GRADED",
      });
      return next;
    });
  };

  const parseNota = (texto: string): number | null => {
    const limpio = texto.trim().replace(",", ".");
    if (limpio === "") return null;
    const n = parseFloat(limpio);
    if (Number.isNaN(n) || n < 1 || n > 7) return null;
    return Math.round(n * 10) / 10; // un decimal
  };

  const pegarDesdeExcel = (texto: string, inicio = 0) => {
    // Separa por líneas, luego por tab o coma. Cada línea = un alumno en orden.
    const lineas = texto.trim().split(/\r?\n/).filter((l) => l.trim() !== "");
    const ids = Array.from(notas.keys()).slice(inicio);
    for (let i = 0; i < Math.min(lineas.length, ids.length); i++) {
      const celdas = lineas[i].split(/[\t,]/).filter((c) => c.trim() !== "");
      const valor = parseNota(celdas[0]);
      if (valor !== null) {
        setValor(ids[i], valor);
      }
    }
  };

  // Enter baja al siguiente alumno; arriba/abajo recorren la columna.
  const alTeclado = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key !== "Enter" && event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const destino = event.key === "ArrowUp" ? index - 1 : index + 1;
    inputs.current[destino]?.focus();
  };

  // Pegar con Ctrl+V en una celda reparte las notas desde ese alumno.
  const alPegar = (event: ClipboardEvent<HTMLInputElement>, index: number) => {
    const texto = event.clipboardData.getData("text");
    if (!/[\n\t,]/.test(texto)) return;
    event.preventDefault();
    pegarDesdeExcel(texto, index);
  };

  const copiarNotas = async () => {
    const texto = Array.from(notas.entries())
      .map(([id, n]) => {
        const alumno = alumnos.find((a) => a.id === id);
        return `${alumno?.nombre ?? ""}\t${n.valor ?? ""}`;
      })
      .join("\n");
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // Safari en HTTP (o sin permiso): el método viejo sigue funcionando.
      const area = document.createElement("textarea");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.value = texto;
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    toast.success("Copiado al portapapeles");
  };

  const hayCambios = alumnos.some((a) => (notas.get(a.id)?.valor ?? null) !== a.valor);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <h1 className="text-lg font-bold tracking-tight">
          {evaluationName}
        </h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Ponderación: {weight}%
        </p>
      </div>

      <div className="flex gap-2 mb-3">
        <button
          type="button"
          onClick={() => void copiarNotas()}
          className="flex-1 rounded-control border border-success bg-success-soft px-3 py-2 text-xs font-semibold text-success"
        >
          Copiar notas
        </button>
        <button
          onClick={() => {
            const texto = prompt(
              "Pega las notas del Excel (una por línea, separadas por tab o coma). Formato: nombre, nota.",
            );
            if (texto) pegarDesdeExcel(texto);
          }}
          className="flex-1 rounded-control border border-primary bg-transparent px-3 py-2 text-xs font-semibold text-primary"
        >
          Pegar desde Excel
        </button>
      </div>
      <p className="-mt-2 text-[11px] text-muted-foreground">
        Enter o ↓ baja al siguiente alumno; ↑ sube. Ctrl+V en una nota reparte las filas desde ahí.
      </p>

      <form ref={form} action={action} className="space-y-1">
        <input type="hidden" name="evaluationId" value={evaluationId} />
        {alumnos.map((a, index) => {
          const actual = notas.get(a.id);
          const valorTexto = actual?.valor ?? "";
          return (
            <div
              key={a.id}
              className="flex items-center justify-between gap-2 p-2 rounded-control border border-border bg-surface"
            >
              <span className="text-sm font-medium truncate">{a.nombre}</span>
              <div className="flex gap-1">
                <input
                  ref={(element) => { inputs.current[index] = element; }}
                  name="nota"
                  type="text"
                  inputMode="decimal"
                  placeholder="–"
                  value={valorTexto}
                  onChange={(e) => setValor(a.id, parseNota(e.target.value))}
                  onKeyDown={(e) => alTeclado(e, index)}
                  onPaste={(e) => alPegar(e, index)}
                  className="w-16 rounded-control border px-1.5 py-1.5 text-xs text-center text-foreground"
                />
                {actual?.estado === "GRADED" ? (
                  <span className="text-xs text-muted-foreground">guardada</span>
                ) : null}
              </div>
            </div>
          );
        })}
        {hayCambios ? (
          <SubmitButton
            className="w-full rounded-control border border-primary bg-transparent px-4 py-3 text-sm font-semibold text-primary"
            pendingLabel="Guardando..."
          >
            Guardar notas
          </SubmitButton>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            No hay cambios para guardar.
          </p>
        )}
        {state?.error ? (
          <p className="mt-2 text-sm text-danger">{state.error}</p>
        ) : null}
      </form>
    </div>
  );
}
