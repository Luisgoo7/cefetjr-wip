import Link from "next/link";
import { redirect } from "next/navigation";
import { Topo } from "@/components/Topo";
import { FormAcao } from "@/components/FormAcao";
import { SelectAuto } from "@/components/SelectAuto";
import { acessoTotal, exigirEu } from "@/lib/sessao";
import { alocar, definirLimite } from "./actions";

type Membro = { id: number; nome: string; papel: string; disponibilidade_projetos: number | null };
type Linha = Membro & { projetos: { id: number; nome: string }[]; internas: string[] };
const GRUPOS = [["consultor", "Consultores"], ["gerente", "Gerentes"], ["cs", "CS"]] as const;

function situacao(l: Linha) {
  const n = l.projetos.length, lim = l.disponibilidade_projetos;
  if (lim === null) return n ? { t: `${n} projeto${n > 1 ? "s" : ""}`, cls: "" } : { t: "Sem projeto", cls: "text-petroleo font-semibold" };
  if (n > lim) return { t: `▲ ${n} de ${lim}, acima do limite`, cls: "text-[#8e2418] font-semibold" };
  if (n === lim) return { t: `${n} de ${lim}, completo`, cls: "" };
  return { t: `${n} de ${lim}, ${lim - n} vaga${lim - n > 1 ? "s" : ""}`, cls: "text-petroleo font-semibold" };
}

/** Capacidade alocativa: calculada das equipes dos projetos em andamento (fora os arquivados). */
export default async function Capacidade() {
  const { supabase, eu, pode } = await exigirEu();
  if (!acessoTotal(eu.papel)) redirect("/");
  const [{ data: ms }, { data: ps }, { data: ats }] = await Promise.all([
    supabase.from("membros").select("id, nome, papel, disponibilidade_projetos").eq("ativo", true).order("nome"),
    supabase.from("projetos").select("id, nome").eq("status", "Em andamento").is("arquivado_em", null).order("nome"),
    supabase.from("atuacoes_internas").select("membro_id, descricao"),
  ]);
  const membros = (ms ?? []) as Membro[];
  const projetos = ps ?? [];
  const { data: vs } = projetos.length
    ? await supabase.from("projeto_membros").select("projeto_id, membro_id, funcao").in("projeto_id", projetos.map((p) => p.id))
    : { data: [] };
  const vinculos = vs ?? [];

  const grupos = GRUPOS.map(([f, rot]) => {
    const linhas: Linha[] = membros
      .filter((m) => m.papel === f || vinculos.some((v) => v.membro_id === m.id && v.funcao === f))
      .map((m) => ({
        ...m,
        projetos: projetos.filter((p) => vinculos.some((v) => v.membro_id === m.id && v.projeto_id === p.id && v.funcao === f)),
        internas: (ats ?? []).filter((a) => a.membro_id === m.id).map((a) => a.descricao),
      }))
      .sort((a, b) => b.projetos.length - a.projetos.length || a.nome.localeCompare(b.nome));
    return { f, rot, linhas, livres: linhas.filter((l) => !l.projetos.length).length };
  });

  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-7xl mx-auto px-5 py-8 space-y-8">
        <header>
          <h1 className="titulo text-4xl">Capacidade <span className="destaque">da equipe.</span></h1>
          <p className="text-grafite mt-2 max-w-2xl">Quem está em cada projeto em andamento, calculado pelas equipes. Defina o limite de projetos de uma pessoa para ver as vagas dela.</p>
        </header>

        <section className="cartao p-5 md:p-6">
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-5">
            <div><dt className="rotulo">Projetos em andamento</dt><dd className="titulo text-3xl mt-1">{projetos.length}</dd></div>
            {grupos.map((g) => (
              <div key={g.f}><dt className="rotulo">{g.rot} em projeto</dt><dd className="titulo text-3xl mt-1 tabular-nums">{g.linhas.length - g.livres}<span className="text-lg text-grafite font-medium"> de {g.linhas.length}</span></dd></div>
            ))}
          </dl>
          {pode("equipe") && (
            <FormAcao acao={alocar} botao="Alocar" className="mt-6 pt-5 border-t border-linha grid md:grid-cols-[1fr_1fr_10rem_auto] gap-2 items-end [&>div]:mt-0">
              <label><span className="rotulo">Pessoa</span>
                <select name="membro_id" defaultValue=""><option value="" disabled>Escolha…</option>{membros.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
              <label><span className="rotulo">Projeto</span>
                <select name="projeto_id" defaultValue=""><option value="" disabled>Escolha…</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
              <label><span className="rotulo">Função</span>
                <select name="funcao" defaultValue="consultor"><option value="consultor">Consultor(a)</option><option value="gerente">Gerente</option><option value="cs">CS</option><option value="de_mentor">DE mentor</option><option value="orientador">Orientador(a)</option></select></label>
            </FormAcao>
          )}
        </section>

        {grupos.map((g) => (
          <section key={g.f} className="cartao overflow-hidden">
            <div className="p-5 pb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="titulo text-xl">{g.rot}</h2>
              <p className="text-sm text-grafite">{g.livres} sem projeto em andamento</p>
            </div>
            <ul className="divide-y divide-linha border-t border-linha">
              {g.linhas.map((l) => {
                const s = situacao(l);
                return (
                  <li key={l.id} className="px-5 py-3 grid md:grid-cols-[15rem_1fr_12rem_7rem] gap-x-5 gap-y-1.5 items-center text-sm">
                    <span className="font-semibold">{l.nome}</span>
                    <span className="min-w-0">
                      {l.projetos.map((p, i) => <span key={p.id}>{i > 0 && ", "}<Link href={`/projetos/${p.id}`} className="underline-offset-4 hover:underline hover:text-traco">{p.nome}</Link></span>)}
                      {!l.projetos.length && <span className="text-grafite">—</span>}
                      {l.internas.length > 0 && <span className="block text-grafite">Interno: {l.internas.join(", ")}</span>}
                    </span>
                    <span className={s.cls}>{s.t}</span>
                    {pode("membros") ? (
                      <SelectAuto acao={definirLimite.bind(null, l.id)} nome="limite" valor={l.disponibilidade_projetos === null ? "" : String(l.disponibilidade_projetos)}
                        rotulo={`Limite de projetos de ${l.nome}`} opcoes={[["", "Sem limite"], ...[0, 1, 2, 3, 4, 5].map((n) => [String(n), `Até ${n}`] as [string, string])]} />
                    ) : <span className="text-grafite">{l.disponibilidade_projetos === null ? "Sem limite" : `Até ${l.disponibilidade_projetos}`}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
