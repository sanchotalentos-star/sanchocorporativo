import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";

/** Origem pública real (respeita proxy/CDN), para o cookie de sessão valer no mesmo host. */
function origem(req: Request) {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const base = origem(req);
  if (!code) return NextResponse.redirect(`${base}/login`);
  const sb = await supabaseServidor();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${base}/login?erro=link`);
  // vincula o login ao agente pré-cadastrado com o mesmo e-mail
  await sb.rpc("vincular_agente");
  return NextResponse.redirect(`${base}/hoje`);
}
