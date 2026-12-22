"use client";

import { useEffect, useRef, useState } from "react";

/** Botão que só age depois de segurado por 1,2 s (mouse, toque, Enter ou Espaço). Soltar antes cancela. */
export function BotaoSegurar({ children, aoConfirmar, disabled }: {
  children: React.ReactNode; aoConfirmar: () => void; disabled?: boolean;
}) {
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [segurando, setSegurando] = useState(false);
  useEffect(() => () => clearTimeout(relogio.current), []);

  const soltar = () => { clearTimeout(relogio.current); setSegurando(false); };
  const segurar = () => {
    if (disabled) return;
    clearTimeout(relogio.current);
    setSegurando(true);
    relogio.current = setTimeout(() => { setSegurando(false); aoConfirmar(); }, 1200);
  };
  const tecla = (e: React.KeyboardEvent) => e.key === "Enter" || e.key === " ";
  return (
    <button type="button" disabled={disabled} aria-busy={disabled} data-segurando={segurando || undefined}
      className="btn btn-segurar !bg-[#c0392b] !py-1 !px-3 select-none touch-none"
      onPointerDown={(e) => { if (e.button === 0) segurar(); }} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar}
      onContextMenu={(e) => e.preventDefault()} onBlur={soltar}
      onKeyDown={(e) => { if (!tecla(e)) return; e.preventDefault(); if (!e.repeat) segurar(); }}
      onKeyUp={(e) => { if (tecla(e)) { e.preventDefault(); soltar(); } }}
      // leitor de tela aciona o botão sem mouse nem tecla (detail 0): a pergunta anterior já serviu de confirmação
      onClick={(e) => { if (e.detail === 0) aoConfirmar(); }}>
      <span className="relative">{children}</span>
    </button>
  );
}
