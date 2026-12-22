import Image from "next/image";
import Link from "next/link";
import { NumeroVivo } from "@/components/NumeroVivo";
import { BotaoTema } from "@/components/BotaoTema";
import { sair } from "@/app/login/actions";
import { supabaseServer } from "@/lib/supabase/server";
import { acessoTotal, NOME_PAPEL, soLeitura, type Eu } from "@/lib/sessao";

export async function Topo({ eu }: { eu: Eu }) {
  const leitor = soLeitura(eu.papel);
  // alertas abertos (gerente, CS e diretoria); o banco já filtra pelos projetos de cada um
  let alertas = 0;
  if (!leitor) {
    const supabase = await supabaseServer();
    const { data } = await supabase.rpc("meus_alertas");
    alertas = Array.isArray(data) ? data.length : 0;
  }
  return (
    <header className="bg-tinta text-white">
      <div className="max-w-7xl mx-auto px-5 min-h-16 flex flex-wrap sm:flex-nowrap items-center gap-x-6 pt-3 sm:pt-0 gap-y-3">
        <Link href="/" className="flex items-center gap-3" aria-label="WIP CEFET Jr. — início">
          <Image src="/logo-cefetjr-negativo.png" alt="CEFET Jr." width={104} height={28} priority className="h-7 w-auto" />
          <span className="text-turquesa font-bold text-sm tracking-wide border-l border-white/20 pl-3">WIP</span>
        </Link>
        <nav className="order-last sm:order-none basis-full sm:basis-auto flex gap-5 text-sm font-semibold text-white/75 overflow-x-auto snap-x *:snap-start whitespace-nowrap pb-3 sm:pb-0" aria-label="Principal">
          <Link href="/meu-dia" className="hover:text-white inline-flex items-center gap-1.5">
            Meu dia
            {alertas > 0 && (
              <span className="min-w-5 h-5 px-1.5 rounded-full bg-sinal text-noite text-xs font-bold inline-flex items-center justify-center"
                aria-label={`${alertas} alerta(s)`}><NumeroVivo valor={alertas > 99 ? "99+" : alertas} /></span>
            )}
          </Link>
          <Link href="/" className="hover:text-white">Projetos</Link>
          {!leitor && <Link href="/cliente" className="hover:text-white">Cliente</Link>}
          {!leitor && <Link href="/historico" className="hover:text-white">Histórico</Link>}
          {acessoTotal(eu.papel) && <Link href="/capacidade" className="hover:text-white">Capacidade</Link>}
          {acessoTotal(eu.papel) && <Link href="/membros" className="hover:text-white">Membros</Link>}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <span className="hidden sm:block text-right leading-tight">
            <span className="block font-semibold">{eu.nome}</span>
            <span className="rotulo !text-turquesa">{NOME_PAPEL[eu.papel]}</span>
          </span>
          <BotaoTema />
          <form action={sair}>
            <button className="rounded-[10px] border border-white/20 px-3 py-1.5 text-white/80 hover:text-white hover:border-white/50">Sair</button>
          </form>
        </div>
      </div>
    </header>
  );
}
