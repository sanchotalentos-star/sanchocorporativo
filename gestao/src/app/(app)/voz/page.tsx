import { RevisarVoz } from "./RevisarVoz";
import { agenteAtual } from "@/lib/supabase/server";

/** Recebe o que foi falado no artefato "Sancho · Entrada por voz" do Claude, para conferir e salvar. */
export default async function Voz() {
  const eu = (await agenteAtual())!;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        <h1 className="titulo text-3xl">Registro por voz</h1>
        <p className="text-sm text-suave">{eu.nome.split(" ")[0]}, confira o que o Claude entendeu. Desmarque o que não estiver certo e salve.</p>
      </header>
      <RevisarVoz gestor={eu.papel === "gestor"} />
    </div>
  );
}
