import { redirect } from "next/navigation";
import { Navegacao } from "@/components/Navegacao";
import { agenteAtual, ehSupervisao } from "@/lib/supabase/server";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const agente = await agenteAtual();
  if (!agente) redirect("/login?sem_acesso=1");

  return (
    <div className="min-h-dvh">
      <Navegacao gestor={agente.papel === "gestor"} supervisao={ehSupervisao(agente.papel)} />
      <main className="mx-auto max-w-5xl px-4 pt-5 pb-28 md:pb-10">{children}</main>
    </div>
  );
}
