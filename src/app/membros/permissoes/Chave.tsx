"use client";

import { useState, useTransition } from "react";
import { salvarPermissao } from "./actions";

export function Chave({ papel, recurso, inicial, rotulo, editavel }: { papel: string; recurso: string; inicial: boolean; rotulo: string; editavel: boolean }) {
  const [ligado, setLigado] = useState(inicial);
  const [erro, setErro] = useState<string>();
  const [salvando, iniciar] = useTransition();
  return (
    <span className="inline-flex flex-col items-center">
      <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} disabled={!editavel || salvando}
        onClick={() => {
          const novo = !ligado;
          setLigado(novo);
          setErro(undefined);
          iniciar(async () => {
            const r = await salvarPermissao(papel, recurso, novo);
            if (r.erro) { setLigado(!novo); setErro(r.erro); }
          });
        }}
        className={`group w-11 h-6 rounded-full p-0.5 transition-colors ${ligado ? "bg-petroleo" : "bg-grafite/60"} ${editavel ? "cursor-pointer" : "cursor-not-allowed opacity-70"}`}>
        <span className={`block w-5 h-5 rounded-full bg-white transition-[width,transform] group-enabled:group-active:w-6 ${ligado ? "translate-x-5 group-enabled:group-active:translate-x-4" : ""}`} />
      </button>
      <span className="text-xs text-grafite mt-0.5">{ligado ? "Pode" : "Não pode"}</span>
      {erro && <span role="alert" className="text-xs text-erro max-w-32">{erro}</span>}
    </span>
  );
}
