import Link from "next/link";
import { redirect } from "next/navigation";
import { Topo } from "@/components/Topo";
import { FormAcao } from "@/components/FormAcao";
import { acessoTotal, exigirEu } from "@/lib/sessao";
import { STATUS_PROJETO } from "@/lib/formato";
import { criarProjeto } from "./actions";

export default async function NovoProjeto() {
  const { supabase, eu, pode } = await exigirEu();
  if (!acessoTotal(eu.papel) || !pode("novo_projeto")) redirect("/");
  const { data } = await supabase.from("membros").select("id, nome, papel").eq("ativo", true).order("nome");
  const membros = data ?? [];
  // quem já tem o papel aparece primeiro
  const opcoes = (papel: string) => [...membros].sort((a, b) => Number(b.papel === papel) - Number(a.papel === papel));
  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-4xl mx-auto px-5 py-8">
        <Link href="/" className="rotulo hover:!text-tinta">← todos os projetos</Link>
        <h1 className="titulo text-4xl mt-3">Novo projeto</h1>
        <p className="text-grafite mt-2">Só o nome é obrigatório. O resto dá para completar depois na ficha do projeto.</p>
        <FormAcao acao={criarProjeto} botao="Criar projeto" limpar={false} className="cartao mt-6 p-5 md:p-8">
          <fieldset className="grid sm:grid-cols-2 gap-4">
            <legend className="titulo text-lg mb-3">Dados</legend>
            <label className="sm:col-span-2"><span className="rotulo">Nome do projeto</span><input name="nome" required /></label>
            <label className="sm:col-span-2"><span className="rotulo">Serviço</span><input name="servico" placeholder="Ex.: Mapeamento de processos" /></label>
            <label><span className="rotulo">Início</span><input name="inicio" type="date" /></label>
            <label><span className="rotulo">Término previsto</span><input name="termino" type="date" /></label>
            <label><span className="rotulo">Status</span><select name="status" defaultValue="Em andamento">{STATUS_PROJETO.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label><span className="rotulo">Total previsto</span><input name="total_previsto" inputMode="decimal" /></label>
            <label className="flex items-center gap-2 text-sm"><input name="interno" type="checkbox" className="!w-4 h-4" />Projeto interno</label>
          </fieldset>
          <fieldset className="mt-8 grid sm:grid-cols-2 gap-4">
            <legend className="titulo text-lg mb-3">Equipe</legend>
            {([["gerente", "Gerente"], ["cs", "CS"]] as const).map(([f, rot]) => (
              <label key={f}><span className="rotulo">{rot}</span>
                <select name={f} defaultValue=""><option value="">Definir depois</option>{opcoes(f).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
            ))}
            <div className="sm:col-span-2">
              <p className="rotulo mb-1" id="rot-consultores">Consultores</p>
              <div role="group" aria-labelledby="rot-consultores" className="max-h-56 overflow-y-auto border border-linha rounded-[10px] p-3 grid sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                {membros.filter((m) => m.papel === "consultor").map((m) => (
                  <label key={m.id} className="flex items-center gap-2"><input type="checkbox" name="consultor" value={m.id} className="!w-4 h-4 shrink-0" />{m.nome}</label>
                ))}
              </div>
            </div>
          </fieldset>
          <fieldset className="mt-8 grid gap-4">
            <legend className="titulo text-lg mb-3">Links</legend>
            <label><span className="rotulo">Pasta no Google Drive</span><input name="drive_url" type="url" placeholder="https://drive.google.com/drive/folders/…" /></label>
            <label><span className="rotulo">Contrato</span><input name="contrato_url" type="url" placeholder="https://…" /></label>
            <label><span className="rotulo">Escopo</span><input name="escopo_url" type="url" placeholder="https://…" /></label>
          </fieldset>
        </FormAcao>
      </main>
    </>
  );
}
