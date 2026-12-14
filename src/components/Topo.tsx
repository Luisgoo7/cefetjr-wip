import Image from "next/image";
import Link from "next/link";
import { sair } from "@/app/login/actions";
import { acessoTotal, NOME_PAPEL, type Eu } from "@/lib/sessao";

export function Topo({ eu }: { eu: Eu }) {
  return (
    <header className="bg-tinta text-white">
      <div className="max-w-7xl mx-auto px-5 h-16 flex items-center gap-6">
        <Link href="/" className="flex items-center gap-3" aria-label="WIP CEFET Jr. — início">
          <Image src="/logo-cefetjr-negativo.png" alt="CEFET Jr." width={104} height={28} priority className="h-7 w-auto" />
          <span className="text-turquesa font-bold text-sm tracking-wide border-l border-white/20 pl-3">WIP</span>
        </Link>
        <nav className="flex gap-5 text-sm font-semibold text-white/75">
          <Link href="/" className="hover:text-white">Projetos</Link>
          <Link href="/historico" className="hover:text-white">Histórico</Link>
          {acessoTotal(eu.papel) && <Link href="/membros" className="hover:text-white">Membros</Link>}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <span className="hidden sm:block text-right leading-tight">
            <span className="block font-semibold">{eu.nome}</span>
            <span className="rotulo !text-turquesa">{NOME_PAPEL[eu.papel]}</span>
          </span>
          <form action={sair}>
            <button className="rounded-[10px] border border-white/20 px-3 py-1.5 text-white/80 hover:text-white hover:border-white/50">Sair</button>
          </form>
        </div>
      </div>
    </header>
  );
}
