"use client";

import { useState, useTransition } from "react";
import { dispensarAlerta } from "./actions";

export function BotaoDispensar({ chave }: { chave: string }) {
  const [rodando, iniciar] = useTransition();
  const [erro, setErro] = useState<string>();
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={rodando} title="Esconde este alerta por 7 dias, ou até a situação mudar"
        className="text-sm font-semibold text-grafite hover:text-tinta underline-offset-4 hover:underline disabled:opacity-50"
        onClick={() => iniciar(async () => { const r = await dispensarAlerta(chave); if (r?.erro) setErro(r.erro); })}>
        {rodando ? "…" : "Dispensar"}
      </button>
      {erro && <span role="alert" className="text-sm text-erro">{erro}</span>}
    </span>
  );
}
