// Parser puro de firmantes para solicitudes de firma ("Nombre;correo" por línea).
export type Firmante = {
  nombre: string;
  email: string;
  estado: "PENDIENTE" | "FIRMADA" | "RECHAZADA";
  fecha: string | null;
};

export function parsearFirmantes(texto: string): Firmante[] {
  const firmantes: Firmante[] = [];
  for (const lineaCruda of texto.split(/\r?\n/)) {
    const linea = lineaCruda.trim();
    if (!linea) continue;
    const entreAngulos = /<([^>]+)>/.exec(linea);
    let nombre = linea;
    let email = "";
    if (entreAngulos) {
      email = entreAngulos[1].trim().toLowerCase();
      nombre = linea.replace(entreAngulos[0], "").trim().replace(/[;|]\s*$/, "");
    } else if (linea.includes(";") || linea.includes(",")) {
      const partes = linea.split(/[;,]/).map((p) => p.trim());
      nombre = partes[0] ?? "";
      email = (partes[1] ?? "").toLowerCase();
    } else {
      const partes = linea.split(/\s+/);
      const ultimo = partes[partes.length - 1] ?? "";
      if (ultimo.includes("@")) {
        email = ultimo.toLowerCase();
        nombre = partes.slice(0, -1).join(" ");
      }
    }
    if (nombre && email.includes("@")) {
      firmantes.push({ nombre, email, estado: "PENDIENTE", fecha: null });
    }
  }
  return firmantes;
}
