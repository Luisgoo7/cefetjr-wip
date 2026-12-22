import Image from "next/image";

const Bloco = ({ className = "" }: { className?: string }) => <div className={`bg-linha rounded-[10px] ${className}`} />;

/** Tela de carregamento: o topo fica no lugar e o conteúdo aparece em blocos com o formato da página. */
export function Esqueleto({ forma, logo }: { forma: "cards" | "listas" | "tabela"; logo?: React.ReactNode }) {
  return (
    <>
      <div className="bg-tinta min-h-16 flex items-center">
        <div className="max-w-7xl w-full mx-auto px-5">
          <Image src="/logo-cefetjr-negativo.png" alt="" width={104} height={28} priority className="h-7 w-auto" />
        </div>
      </div>
      <div role="status" className="max-w-7xl mx-auto px-5 py-8">
        <span className="sr-only">Carregando…</span>
        <div aria-hidden className="esqueleto space-y-6">
          <div className="flex gap-5 items-center">
            {logo}
            <div className="flex-1 space-y-3"><Bloco className="h-4 w-40" /><Bloco className="h-10 w-full max-w-md" /></div>
          </div>
          {forma === "cards" && <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">{Array.from({ length: 6 }, (_, i) => <Bloco key={i} className="h-80 !rounded-[20px]" />)}</div>}
          {forma === "listas" && <><Bloco className="h-56 !rounded-[16px]" /><div className="grid lg:grid-cols-2 gap-6"><Bloco className="h-72 !rounded-[16px]" /><Bloco className="h-72 !rounded-[16px]" /></div></>}
          {forma === "tabela" && <div className="space-y-2">{Array.from({ length: 9 }, (_, i) => <Bloco key={i} className="h-12" />)}</div>}
        </div>
      </div>
    </>
  );
}
