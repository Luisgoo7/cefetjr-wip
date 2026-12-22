"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const ESTILO = {
  linha: {
    nav: "gap-1 border-b border-linha overflow-x-auto overflow-y-hidden whitespace-nowrap snap-x [scrollbar-width:none]",
    link: "px-4 py-2.5 -mb-px border-b-2 border-transparent font-semibold", ativo: "text-tinta", inativo: "text-grafite hover:text-tinta",
    fixo: "!border-traco", marca: "border-b-2 border-traco",
  },
  pilula: {
    nav: "flex-wrap gap-2",
    link: "px-3 py-1 rounded-full border", ativo: "text-white border-transparent", inativo: "border-linha hover:border-traco",
    fixo: "bg-petroleo", marca: "rounded-full bg-petroleo",
  },
};

/** Abas e filtros por link. A marca desliza para o destino no clique, sem esperar o servidor. */
export function Abas({ itens, atual, rotulo, estilo = "linha", className = "" }: {
  itens: { k: string; rot: string; href: string }[]; atual: string; rotulo: string; estilo?: keyof typeof ESTILO; className?: string;
}) {
  const e = ESTILO[estilo];
  const nav = useRef<HTMLElement>(null);
  const [alvo, setAlvo] = useState(atual);
  const [visto, setVisto] = useState(atual);
  const [pos, setPos] = useState<{ x: number; y: number; w: number; h: number }>();
  if (visto !== atual) { setVisto(atual); setAlvo(atual); }

  useEffect(() => {
    const n = nav.current;
    if (!n) return;
    const medir = new ResizeObserver(() => {
      const a = n.querySelector<HTMLElement>("[data-ativo]");
      setPos(a ? { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight } : undefined);
    });
    medir.observe(n);
    return () => medir.disconnect();
  }, [alvo]);

  return (
    <nav ref={nav} aria-label={rotulo} data-indo={alvo !== atual || undefined} className={`relative flex text-sm ${e.nav} ${className}`}>
      {pos && <span aria-hidden className={`marca-aba absolute left-0 top-0 ${e.marca}`} style={{ width: pos.w, height: pos.h, transform: `translate(${pos.x}px, ${pos.y}px)` }} />}
      {itens.map(({ k, rot, href }) => (
        <Link key={k} href={href} scroll={false} onNavigate={() => setAlvo(k)} data-ativo={alvo === k || undefined} aria-current={atual === k ? "page" : undefined}
          className={`relative snap-start transition-colors ${e.link} ${alvo === k ? `${e.ativo} ${pos ? "" : e.fixo}` : e.inativo}`}>{rot}</Link>
      ))}
    </nav>
  );
}
