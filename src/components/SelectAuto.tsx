"use client";

import { useTransition } from "react";

/** Select que salva sozinho ao trocar a opção (sem botão "ok"). */
export function SelectAuto({ acao, nome, valor, opcoes, rotulo, className = "" }: {
  acao: (f: FormData) => Promise<void>;
  nome: string;
  valor: string;
  opcoes: [string, string][];
  rotulo: string;
  className?: string;
}) {
  const [salvando, iniciar] = useTransition();
  return (
    <select name={nome} defaultValue={valor} aria-label={rotulo} disabled={salvando}
      className={`!py-1 text-sm ${salvando ? "opacity-60" : ""} ${className}`}
      onChange={(e) => {
        const f = new FormData();
        f.set(nome, e.currentTarget.value);
        iniciar(() => acao(f));
      }}>
      {opcoes.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}
