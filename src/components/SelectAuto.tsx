"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Visto } from "./Visto";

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
  const [salvo, setSalvo] = useState(false);
  const [atual, setAtual] = useOptimistic(valor);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="relative">
        <span role="status" className="absolute right-full mr-1.5 top-1/2 -translate-y-1/2 text-ok">{salvo && !salvando && <><Visto className="block" /><span className="sr-only">Salvo</span></>}</span>
        {/* continua ativo enquanto salva: desativar tiraria o foco de quem usa o teclado */}
        <select name={nome} value={atual} aria-label={rotulo} aria-busy={salvando} aria-invalid={!!erro}
          className={`!py-1 text-sm ${className}`}
          onChange={(e) => {
            const novo = e.currentTarget.value;
            const f = new FormData();
            f.set(nome, novo);
            setErro(undefined);
            setSalvo(false);
            iniciar(async () => {
              setAtual(novo);
              const r = await acao(f).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
              if (r && r.erro) setErro(r.erro); else setSalvo(true);
            });
          }}>
          {opcoes.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </span>
      {erro && <span role="alert" className="text-xs text-erro max-w-56 text-right">{erro}</span>}
    </span>
  );
}
