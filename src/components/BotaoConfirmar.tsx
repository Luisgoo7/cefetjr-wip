"use client";

import { useRef, useState, useTransition } from "react";
import { recolher } from "@/lib/recolher";
import { BotaoSegurar } from "./BotaoSegurar";

type Estado = { erro?: string; ok?: string } | undefined;

/**
 * Ação que pede confirmação no próprio lugar antes de executar (excluir, arquivar).
 * Dentro de um [data-linha], a linha se recolhe na hora. Com `segurar`, exige manter o botão pressionado.
 */
export function BotaoConfirmar({ acao, rotulo, pergunta, confirmar, segurar = false }: {
  acao: () => Promise<Estado>; rotulo: string; pergunta: string; confirmar: string; segurar?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string>();
  const [rodando, iniciar] = useTransition();
  const caixa = useRef<HTMLSpanElement>(null);
  if (!aberto) {
    return <button type="button" onClick={() => setAberto(true)} className="alvo text-sm font-semibold text-erro hover:underline underline-offset-4">{rotulo}</button>;
  }
  const executar = () => {
    const desfazer = caixa.current ? recolher(caixa.current) : () => {};
    setErro(undefined);
    iniciar(async () => {
      const r = await acao().catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r?.erro) { desfazer(); setErro(r.erro); } else setAberto(false);
    });
  };
  return (
    <span ref={caixa} className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label={pergunta}>
      <span>{pergunta}</span>
      {segurar
        ? <BotaoSegurar disabled={rodando} aoConfirmar={executar}>{rodando ? "Aguarde…" : confirmar}</BotaoSegurar>
        : <button type="button" disabled={rodando} aria-busy={rodando} className="btn !bg-[#c0392b] !py-1 !px-3" onClick={executar}>{rodando ? "Aguarde…" : confirmar}</button>}
      <button type="button" disabled={rodando} className="btn btn-linha !py-1 !px-3" onClick={() => { setAberto(false); setErro(undefined); }}>Cancelar</button>
      {erro && <span role="alert" className="text-erro">{erro}</span>}
    </span>
  );
}
