import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { obtenerPerfil } from "@/lib/perfil";
import { msConfig, urlAutorizacion } from "@/lib/msGraph";

export const runtime = "nodejs";

// Inicia la conexión del buzón logistica@ (solo Compras/Administrador con sesión).
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect("https://gto-logistica.vercel.app/login");

  const perfil = await obtenerPerfil(supabase);
  if (!perfil || !(perfil.es_compras || ["admin", "usuario", "compras"].includes(perfil.rol))) {
    return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  }
  if (!msConfig().secret) {
    return NextResponse.json({ error: "Falta configurar MS_CLIENT_SECRET en Vercel" }, { status: 500 });
  }

  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(urlAutorizacion(state));
  res.cookies.set("ms_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/ms", maxAge: 600 });
  return res;
}
