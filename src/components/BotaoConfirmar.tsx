"use client";

import { useState, useTransition } from "react";

type Estado = { erro?: string; ok?: string } | undefined;

/** Ação que pede confirmação no próprio lugar antes de executar (excluir, arquivar). */
export function BotaoConfirmar({ acao, rotulo, pergunta, confirmar }: {
  acao: () => Promise<Estado>; rotulo: string; pergunta: string; confirmar: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string>();
  const [rodando, iniciar] = useTransition();
  if (!aberto) {
    return <button type="button" onClick={() => setAberto(true)} className="text-sm font-semibold text-erro hover:underline underline-offset-4">{rotulo}</button>;
  }
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label={pergunta}>
      <span>{pergunta}</span>
      <button type="button" disabled={rodando} className="btn !bg-erro !py-1 !px-3"
        onClick={() => iniciar(async () => { const r = await acao(); if (r?.erro) setErro(r.erro); else setAberto(false); })}>
        {rodando ? "Aguarde…" : confirmar}
      </button>
      <button type="button" disabled={rodando} className="btn btn-linha !py-1 !px-3" onClick={() => { setAberto(false); setErro(undefined); }}>Cancelar</button>
      {erro && <span role="alert" className="text-erro">{erro}</span>}
    </span>
  );
}
