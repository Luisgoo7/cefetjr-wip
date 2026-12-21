"use client";

import { useState } from "react";

/** Número que rola quando muda com a página aberta. No primeiro carregamento fica parado. */
export function NumeroVivo({ valor }: { valor: string | number }) {
  const [visto, setVisto] = useState(valor);
  const [mudou, setMudou] = useState(false);
  if (visto !== valor) { setVisto(valor); setMudou(true); }
  return <span key={valor} className={mudou ? "rolar inline-block" : "inline-block"}>{valor}</span>;
}
