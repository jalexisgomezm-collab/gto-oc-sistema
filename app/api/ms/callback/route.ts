import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MS_CUENTA, canjearCodigo, cuentaDelToken, contarBandeja } from "@/lib/msGraph";

export const runtime = "nodejs";

function pagina(titulo: string, detalle: string, ok: boolean) {
  const color = ok ? "#0A9447" : "#B42318";
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title></head>
<body style="font-family:system-ui,Segoe UI,Arial;background:#f4f6f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
<div style="background:#fff;border-radius:12px;padding:32px 36px;max-width:520px;box-shadow:0 2px 12px rgba(0,0,0,.08)">
<h1 style="color:${color};font-size:22px;margin:0 0 12px">${titulo}</h1>
<p style="color:#333;line-height:1.5;margin:0 0 20px">${detalle}</p>
<a href="/dashboard" style="color:#0A9447;font-weight:600">Volver a Logística</a></div></body></html>`;
  return new NextResponse(html, { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const error = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (error) return pagina("No se conectó el correo", error, false);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const esperado = req.cookies.get("ms_state")?.value;
  if (!code || !state || !esperado || state !== esperado) {
    return pagina("No se conectó el correo", "La solicitud expiró o no es válida. Vuelve a iniciar la conexión desde Logística.", false);
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return pagina("No se conectó el correo", "Inicia sesión en Logística y vuelve a intentarlo.", false);

  try {
    const tok = await canjearCodigo(code);
    const cuenta = await cuentaDelToken(tok.access_token);
    if (cuenta !== MS_CUENTA) {
      return pagina("Cuenta incorrecta", `Se inició sesión con ${cuenta}. Debe ser ${MS_CUENTA}.`, false);
    }
    const { error: e } = await supabase.rpc("ms_guardar_conexion", { p_cuenta: cuenta, p_refresh: tok.refresh_token });
    if (e) return pagina("No se guardó la conexión", e.message, false);

    const bandeja = await contarBandeja(tok.access_token);
    const extra = bandeja ? ` La bandeja de entrada tiene ${bandeja.total} correos (${bandeja.sinLeer} sin leer).` : "";
    const res = pagina("Correo conectado", `El Agente de Compras ya puede leer y enviar correos de ${MS_CUENTA}.${extra}`, true);
    res.cookies.delete("ms_state");
    return res;
  } catch (err: any) {
    return pagina("No se conectó el correo", String(err?.message || err), false);
  }
}
