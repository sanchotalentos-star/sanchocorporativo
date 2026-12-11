"use server";
import { randomInt } from "node:crypto";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

/** Senha provisória legível (sem caracteres ambíguos), trocada pela pessoa no próximo login. */
function senhaProvisoria() {
  const letras = "abcdefghjkmnpqrstuvwxyz", nums = "23456789";
  const p = (s: string, n: number) => Array.from({ length: n }, () => s[randomInt(s.length)]).join("");
  return `Sancho-${p(letras, 4)}${p(nums, 4)}`;
}

export async function redefinirSenha(agenteId: string): Promise<{ ok: true; senha: string } | { ok: false; erro: string }> {
  const eu = await agenteAtual();
  if (eu?.papel !== "gestor") return { ok: false, erro: "Só a gestão pode redefinir senhas." };
  const senha = senhaProvisoria();
  const sb = await supabaseServidor();
  const { error } = await sb.rpc("redefinir_senha", { p_agente: agenteId, p_senha: senha });
  return error ? { ok: false, erro: error.message } : { ok: true, senha };
}
