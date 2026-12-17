"use client";

import { useState, useTransition } from "react";

type Estado = { erro?: string; ok?: string } | undefined | void;

/** Select que salva sozinho ao trocar a opção (sem botão "ok"). Se o banco recusar, volta ao valor salvo e avisa. */
export function SelectAuto({ acao, nome, valor, opcoes, rotulo, className = "" }: {
  acao: (f: FormData) => Promise<Estado>;
  nome: string;
  valor: string;
  opcoes: [string, string][];
  rotulo: string;
  className?: string;
}) {
  const [salvando, iniciar] = useTransition();
  const [erro, setErro] = useState<string>();
  const [atual, setAtual] = useState(valor);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <select name={nome} value={atual} aria-label={rotulo} disabled={salvando} aria-invalid={!!erro}
        className={`!py-1 text-sm ${salvando ? "opacity-60" : ""} ${className}`}
        onChange={(e) => {
          const novo = e.currentTarget.value, antes = atual;
          setAtual(novo);
          setErro(undefined);
          const f = new FormData();
          f.set(nome, novo);
          iniciar(async () => {
            const r = await acao(f);
            if (r && r.erro) { setErro(r.erro); setAtual(antes); }
          });
        }}>
        {opcoes.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      {erro && <span role="alert" className="text-xs text-erro max-w-56 text-right">{erro}</span>}
    </span>
  );
}
