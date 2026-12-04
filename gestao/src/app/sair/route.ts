import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const sb = await supabaseServidor();
  await sb.auth.signOut();
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return NextResponse.redirect(host ? `${proto}://${host}/login` : new URL("/login", req.url), { status: 303 });
}
