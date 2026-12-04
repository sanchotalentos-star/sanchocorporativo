"use client";
import { useState } from "react";

/** Campo de senha com botão de mostrar/ocultar (o gerenciador de senhas do aparelho continua funcionando). */
export function CampoSenha(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [ver, setVer] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={ver ? "text" : "password"}
        className="w-full rounded-xl bg-white text-texto pl-4 pr-12 py-3 text-base outline-none focus:ring-4 focus:ring-marca/50" />
      <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? "Ocultar senha" : "Mostrar senha"} aria-pressed={ver}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-texto/60 hover:text-texto">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {ver && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </div>
  );
}
