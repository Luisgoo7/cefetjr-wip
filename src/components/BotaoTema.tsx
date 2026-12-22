"use client";

/** Alterna claro/escuro e guarda a escolha neste navegador. O tema inicial é aplicado no layout, antes de a página aparecer. */
export function BotaoTema() {
  function trocar(e: React.MouseEvent<HTMLButtonElement>) {
    const raiz = document.documentElement;
    const novo = raiz.dataset.tema === "escuro" ? "claro" : "escuro";
    const aplicar = () => { raiz.dataset.tema = novo; };
    try { localStorage.setItem("tema", novo); } catch { /* navegação privada: vale só até recarregar */ }
    if (!document.startViewTransition) return aplicar();
    const b = e.currentTarget.getBoundingClientRect();
    raiz.style.setProperty("--x", `${b.x + b.width / 2}px`);
    raiz.style.setProperty("--y", `${b.y + b.height / 2}px`);
    raiz.classList.add("trocando-tema");
    document.startViewTransition(aplicar).finished.finally(() => raiz.classList.remove("trocando-tema"));
  }
  return (
    <button type="button" onClick={trocar} aria-label="Alternar tema claro e escuro" title="Tema claro/escuro"
      className="grid place-items-center w-9 h-9 shrink-0 rounded-[10px] border border-white/20 text-white/80 hover:text-white hover:border-white/50">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path className="tema-lua" d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
        <g className="tema-sol"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></g>
      </svg>
    </button>
  );
}
