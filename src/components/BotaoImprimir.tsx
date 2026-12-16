"use client";

export function BotaoImprimir() {
  return <button type="button" className="btn btn-linha" onClick={() => window.print()}>Salvar em PDF</button>;
}
