import { NextResponse } from "next/server";
import { sincronizarRD } from "@/lib/rd/sincronizar";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

/** Sincronização agendada (a cada hora). Protegida por CRON_SECRET (Authorization: Bearer). */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const r = await sincronizarRD(supabaseAdmin(), "agendado");
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
