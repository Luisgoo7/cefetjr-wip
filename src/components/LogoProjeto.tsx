/* eslint-disable @next/next/no-img-element -- URL assinada e temporária do Storage privado: <img> direto */

/** Logo do cliente; sem logo, mostra as iniciais do projeto sobre o petróleo da marca. */
export function LogoProjeto({ url, nome, className = "" }: { url: string | null; nome: string; className?: string }) {
  const iniciais = nome
    .replace(/\[[^\]]*\]/g, "")
    .split(/\s+/)
    .filter((p) => p && /[A-Za-zÀ-ú0-9]/.test(p[0]) && !/^(de|da|do|e|-)$/i.test(p))
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
  if (url) {
    return (
      <div className={`bg-white border border-linha flex items-center justify-center overflow-hidden ${className}`}>
        <img src={url} alt={`Logo de ${nome}`} className="max-w-[78%] max-h-[70%] object-contain" />
      </div>
    );
  }
  return (
    <div aria-hidden className={`relative overflow-hidden bg-tinta flex items-center justify-center ${className}`}>
      <div className="absolute -right-6 -bottom-8 w-2/3 h-2/3 rounded-full bg-turquesa/25 blur-2xl" />
      <span className="relative titulo text-turquesa text-[2.2em]">{iniciais || "?"}</span>
    </div>
  );
}
