// Conexión con Microsoft 365 (buzón logistica@gtoperu.com) para el Agente de Compras.
// Variables de entorno en Vercel (las carga una persona autorizada, nunca en el código):
//   MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET

export const MS_CUENTA = "logistica@gtoperu.com";
export const MS_SCOPES = "offline_access User.Read Mail.ReadWrite Mail.Send";
export const MS_REDIRECT = "https://gto-logistica.vercel.app/api/ms/callback";

export function msConfig() {
  const tenant = process.env.MS_TENANT_ID || "9f88e515-ec86-4433-ab7b-578c5ed274bf";
  const clientId = process.env.MS_CLIENT_ID || "92093bdc-c64a-4c98-a1e6-1299ec5c1121";
  const secret = process.env.MS_CLIENT_SECRET || "";
  return { tenant, clientId, secret };
}

export function urlAutorizacion(state: string) {
  const { tenant, clientId } = msConfig();
  const p = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: MS_REDIRECT,
    response_mode: "query",
    scope: MS_SCOPES,
    state,
    prompt: "select_account",
    login_hint: MS_CUENTA
  });
  return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${p.toString()}`;
}

export async function canjearCodigo(code: string) {
  const { tenant, clientId, secret } = msConfig();
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: secret,
    grant_type: "authorization_code",
    code,
    redirect_uri: MS_REDIRECT,
    scope: MS_SCOPES
  });
  const r = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || "Error al canjear el código");
  return j as { access_token: string; refresh_token: string; expires_in: number };
}

export async function cuentaDelToken(accessToken: string) {
  const r = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || "No se pudo leer la cuenta");
  return String(j.mail || j.userPrincipalName || "").toLowerCase();
}

export async function contarBandeja(accessToken: string) {
  const r = await fetch("https://graph.microsoft.com/v1.0/me/mailFolders/inbox?$select=totalItemCount,unreadItemCount", {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const j = await r.json();
  if (!r.ok) return null;
  return { total: j.totalItemCount as number, sinLeer: j.unreadItemCount as number };
}
