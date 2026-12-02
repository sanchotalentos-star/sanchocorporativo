import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const sb = await supabaseServidor();
    await sb.auth.exchangeCodeForSession(code);
    // vincula o login ao agente pré-cadastrado com o mesmo e-mail
    await sb.rpc("vincular_agente");
  }
  return NextResponse.redirect(new URL("/hoje", url.origin));
}
