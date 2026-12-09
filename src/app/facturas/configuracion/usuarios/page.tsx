import { redirect } from "next/navigation";

import { requireContext } from "@/lib/auth";

export default async function UsuariosPage() {
  // Redirigir a Organización para la gestión de usuarios
  // Los usuarios se gestionan desde ahí por separado de esta empresa
  redirect("/facturas/organizacion");
}