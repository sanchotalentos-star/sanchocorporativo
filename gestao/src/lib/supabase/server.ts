import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function supabaseServidor() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* chamado de Server Component: o middleware renova a sessão */
        }
      },
    },
  });
}

export type Agente = { id: string; nome: string; papel: "gestor" | "consultor" | "leitura" };

/** Agente logado (tabela `agentes` vinculada a auth.users). */
export async function agenteAtual(): Promise<Agente | null> {
  const sb = await supabaseServidor();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await sb.from("agentes").select("id, nome, papel").eq("auth_user_id", user.id).eq("ativo", true).maybeSingle();
  return data as Agente | null;
}
