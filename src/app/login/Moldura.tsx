import Image from "next/image";
import { BotaoTema } from "@/components/BotaoTema";

/** Moldura das telas públicas (entrar / primeiro acesso), no tom do cefetjr.com. */
export function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen grid md:grid-cols-[1.1fr_1fr] bg-papel">
      <section className="escuro relative overflow-hidden bg-tinta text-white p-8 md:p-14 flex flex-col justify-between gap-10 md:m-4 md:rounded-[24px]">
        <div aria-hidden className="absolute -right-32 -bottom-40 w-[32rem] h-[32rem] rounded-full bg-turquesa/20 blur-3xl" />
        <div className="relative flex items-center justify-between gap-4">
          <Image src="/logo-cefetjr-negativo.png" alt="CEFET Jr." width={133} height={36} priority className="h-9 w-auto" />
          <BotaoTema />
        </div>
        <div className="relative">
          <span className="selo">Controle de projetos · WIP</span>
          <h1 className="titulo text-[clamp(2.4rem,5vw,4rem)] leading-[1.02] mt-5">
            Cada projeto acompanhado com <span className="destaque">mais método.</span>
          </h1>
          <p className="mt-5 max-w-md text-white/75">
            Escopo, diário do projeto e satisfação do cliente — cada papel vendo o que é seu.
          </p>
        </div>
        <p className="relative text-sm text-white/50">Empresa Júnior do CEFET/RJ</p>
      </section>
      <section className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm">{children}</div>
      </section>
    </main>
  );
}
