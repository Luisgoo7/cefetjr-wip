import { FormAcao } from "@/components/FormAcao";
import { BotaoConfirmar } from "@/components/BotaoConfirmar";
import { UploadDocumento } from "@/components/UploadDocumento";
import { UploadLogo } from "@/components/UploadLogo";
import type { Papel } from "@/lib/sessao";
import { data, dataHora, num } from "@/lib/formato";
import { anexarLink, arquivarProjeto, salvarDriveProjeto, salvarFicha } from "./actions";
import { EquipeEditavel } from "./EquipeEditavel";

export type Doc = {
  id: number; tipo: string; titulo: string; versao: number; atual: boolean; enviado_em: string;
  link_url: string | null; membros?: { nome: string } | null;
};
export type DadosFicha = {
  nome: string; servico: string | null; inicio: string | null; termino: string | null; interno: boolean;
  total_previsto: number | null; total_executado: number | null; status: string | null;
  drive_url: string | null; pipefy_pipe_id: string | null; logo_path: string | null; arquivado_em: string | null; origem: string;
};
type Vinculo = { funcao: string; membro_id: number; origem: string; membros: { nome: string; papel: Papel } | null };

const FUNCAO: [string, string][] = [["gerente", "Gerente"], ["cs", "CS"], ["consultor", "Consultores"], ["de_mentor", "DE mentor"], ["orientador", "Orientador"]];
const TIPO_DOC: Record<string, string> = { escopo: "Escopo", contrato: "Contrato", proposta: "Proposta", entrega: "Entrega", outro: "Outro" };
const decimal = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

function DocumentoChave({ rotulo, doc, href, vazio }: { rotulo: string; doc?: Doc; href?: string; vazio: string }) {
  return (
    <div>
      <p className="rotulo">{rotulo}</p>
      {doc ? (
        <a href={href} target="_blank" rel="noreferrer" className="mt-1 block font-semibold text-petroleo hover:text-traco underline underline-offset-4 break-words">
          {doc.titulo} ↗
        </a>
      ) : <p className="mt-1 text-sm text-grafite">{vazio}</p>}
      {doc && <p className="text-xs text-grafite mt-0.5">versão {doc.versao} · {dataHora(doc.enviado_em)}</p>}
    </div>
  );
}

/** Ficha do projeto: dados, contrato, escopo, Drive, equipe e documentos num lugar só. */
export function AbaFicha({ projetoId, d, docs, links, equipe, membros, etapa, pode }: {
  projetoId: number; d: DadosFicha; docs: Doc[]; links: Map<number, string>; equipe: Vinculo[];
  membros: { id: number; nome: string; papel: Papel; ativo: boolean }[]; etapa: string | null;
  pode: { dados: boolean; drive: boolean; documentos: boolean; equipe: boolean; arquivar: boolean };
}) {
  const atual = (t: string) => docs.find((x) => x.tipo === t && x.atual);
  const contrato = atual("contrato"), escopo = atual("escopo");

  return (
    <div className="space-y-6">
      <section className="cartao p-5 md:p-6">
        <h2 className="titulo text-2xl">Ficha do projeto</h2>
        <dl className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5">
          {[
            ["Serviço", d.servico ?? "—"], ["Etapa atual", etapa ?? "—"],
            ["Período", `${data(d.inicio)} → ${data(d.termino)}`], ["Previsto / executado", `${num(d.total_previsto)} / ${num(d.total_executado)}`],
          ].map(([k, v]) => <div key={k}><dt className="rotulo">{k}</dt><dd className="mt-1 font-medium">{v}</dd></div>)}
        </dl>
        <div className="mt-6 pt-5 border-t border-linha grid sm:grid-cols-3 gap-6">
          <DocumentoChave rotulo="Contrato" doc={contrato} href={contrato && links.get(contrato.id)} vazio="Nenhum contrato anexado." />
          <DocumentoChave rotulo="Escopo" doc={escopo} href={escopo && links.get(escopo.id)} vazio="Nenhum escopo anexado." />
          <div>
            <p className="rotulo">Pasta no Drive</p>
            {d.drive_url
              ? <a href={d.drive_url} target="_blank" rel="noreferrer" className="mt-1 block font-semibold text-petroleo hover:text-traco underline underline-offset-4">Abrir pasta ↗</a>
              : <p className="mt-1 text-sm text-grafite">Nenhuma pasta ligada.</p>}
          </div>
        </div>

        {(pode.dados || pode.drive) && (
          <details className="mt-6 pt-5 border-t border-linha">
            <summary className="font-semibold text-petroleo cursor-pointer hover:underline underline-offset-4">Editar ficha</summary>
            <div className="mt-4 grid lg:grid-cols-2 gap-8">
              {pode.dados && (
                <FormAcao acao={salvarFicha.bind(null, projetoId)} botao="Salvar ficha" limpar={false}>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="col-span-2"><span className="rotulo">Nome</span><input name="nome" defaultValue={d.nome} /></label>
                    <label className="col-span-2"><span className="rotulo">Serviço</span><input name="servico" defaultValue={d.servico ?? ""} /></label>
                    <label><span className="rotulo">Início</span><input name="inicio" type="date" defaultValue={d.inicio ?? ""} /></label>
                    <label><span className="rotulo">Término</span><input name="termino" type="date" defaultValue={d.termino ?? ""} /></label>
                    <label><span className="rotulo">Total previsto</span><input name="total_previsto" inputMode="decimal" defaultValue={decimal(d.total_previsto)} /></label>
                    <label><span className="rotulo">Total executado</span><input name="total_executado" inputMode="decimal" defaultValue={decimal(d.total_executado)} /></label>
                    <label><span className="rotulo">Nº do pipe no Pipefy</span><input name="pipefy_pipe_id" inputMode="numeric" defaultValue={d.pipefy_pipe_id ?? ""} /></label>
                    <label className="flex items-center gap-2 self-end pb-2 text-sm"><input name="interno" type="checkbox" defaultChecked={d.interno} className="!w-4 h-4" />Projeto interno</label>
                  </div>
                  {d.origem === "planilha" && <p className="text-xs text-grafite mt-2">Este projeto veio da planilha do WIP. Se ela for importada de novo, os dados de lá substituem os daqui.</p>}
                </FormAcao>
              )}
              {pode.drive && (
                <div className="space-y-5">
                  <FormAcao acao={salvarDriveProjeto.bind(null, projetoId)} botao="Salvar link" limpar={false}>
                    <label><span className="rotulo">Pasta do projeto no Google Drive</span>
                      <input name="drive_url" type="url" defaultValue={d.drive_url ?? ""} placeholder="https://drive.google.com/drive/folders/…" /></label>
                    <p className="text-xs text-grafite mt-1">Deixe vazio e salve para remover.</p>
                  </FormAcao>
                  <div><p className="rotulo mb-2">Logo do cliente</p><UploadLogo projetoId={projetoId} temLogo={!!d.logo_path} /></div>
                </div>
              )}
            </div>
          </details>
        )}
      </section>

      {pode.equipe ? <EquipeEditavel projetoId={projetoId} equipe={equipe} membros={membros} /> : (
        <section className="cartao p-5 md:p-6">
          <h2 className="titulo text-lg">Equipe do projeto</h2>
          <dl className="mt-3 grid grid-cols-2 lg:grid-cols-5 gap-4">
            {FUNCAO.map(([f, rot]) => (
              <div key={f}><dt className="rotulo">{rot}</dt><dd className="text-sm mt-1">{equipe.filter((e) => e.funcao === f).map((e) => e.membros?.nome).join(", ") || "—"}</dd></div>
            ))}
          </dl>
        </section>
      )}

      <section className="cartao p-5 md:p-6">
        <h2 className="titulo text-lg">Documentos</h2>
        <ul className="mt-3 text-sm divide-y divide-linha">
          {docs.map((x) => (
            <li key={x.id} className="py-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1">
              <a href={links.get(x.id)} target="_blank" rel="noreferrer" className="font-medium hover:text-traco underline-offset-4 hover:underline break-words min-w-0">{x.titulo}</a>
              <span className="text-grafite">{TIPO_DOC[x.tipo] ?? x.tipo} · versão {x.versao}{x.atual ? "" : " (antiga)"}{x.link_url ? " · link" : ""}</span>
            </li>
          ))}
          {!docs.length && <li className="py-2 text-grafite">Nenhum documento anexado.</li>}
        </ul>
        {pode.documentos && (
          <div className="mt-5 pt-5 border-t border-linha grid lg:grid-cols-2 gap-8">
            <div><h3 className="font-semibold mb-2">Enviar arquivo</h3><UploadDocumento projetoId={projetoId} /></div>
            <div>
              <h3 className="font-semibold mb-2">Anexar por link</h3>
              <FormAcao acao={anexarLink.bind(null, projetoId)} botao="Anexar link">
                <div className="grid sm:grid-cols-[1fr_9rem] gap-2">
                  <input name="titulo" placeholder="Título (opcional)" aria-label="Título do link" />
                  <select name="tipo" aria-label="Tipo do link" defaultValue="escopo">
                    {Object.entries(TIPO_DOC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input name="link_url" type="url" placeholder="https://docs.google.com/…" aria-label="Link do documento" className="sm:col-span-2" />
                </div>
              </FormAcao>
            </div>
          </div>
        )}
      </section>

      {pode.arquivar && (
        <section className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="text-sm text-grafite max-w-xl">
            {d.arquivado_em ? `Arquivado em ${dataHora(d.arquivado_em)}. Ele está fora do painel e do dashboard.` : "Arquivar tira o projeto do painel e do dashboard. Nada é apagado e dá para desarquivar."}
          </p>
          <BotaoConfirmar acao={arquivarProjeto.bind(null, projetoId, !d.arquivado_em)}
            rotulo={d.arquivado_em ? "Desarquivar projeto" : "Arquivar projeto"}
            pergunta={d.arquivado_em ? "Voltar este projeto para o painel?" : "Tirar este projeto do painel?"}
            confirmar={d.arquivado_em ? "Desarquivar" : "Arquivar"} />
        </section>
      )}
    </div>
  );
}
