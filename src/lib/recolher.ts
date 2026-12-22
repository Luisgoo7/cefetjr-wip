/**
 * Recolhe a linha ([data-linha]) antes de o servidor responder. Quando a exclusão volta, o React tira a linha da tela.
 * Devolve uma função que desfaz, para usar se o servidor recusar.
 */
export function recolher(de: Element): () => void {
  const linha = de.closest<HTMLElement>("[data-linha]");
  if (!linha) return () => {};
  const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;
  linha.style.overflow = "hidden";
  const anim = linha.animate(
    [{ height: `${linha.offsetHeight}px`, opacity: 1 }, { height: "0px", minHeight: "0px", paddingBlock: "0px", marginBlock: "0px", borderBlockWidth: "0px", opacity: 0 }],
    { duration: parado ? 0 : 220, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "forwards" },
  );
  return () => { anim.cancel(); linha.style.overflow = ""; };
}
