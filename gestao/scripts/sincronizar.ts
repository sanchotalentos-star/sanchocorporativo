/** Sincronização manual via linha de comando: npx tsx --env-file=.env.local scripts/sincronizar.ts [--completa] */
import { createClient } from "@supabase/supabase-js";
import { sincronizarRD } from "../src/lib/rd/sincronizar";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
sincronizarRD(sb, "manual", { completa: process.argv.includes("--completa") }).then((r) => {
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
});
