import { FormAcao } from "./FormAcao";
import { num } from "@/lib/formato";
import { criarIndicador, registrarMedicao } from "@/app/projetos/[id]/actions";

type Ind = {
  id: number; nome: string; unidade: string | null; formula: string | null; meta: number | null; sentido: string;
  periodicidade: string | null; indicador_medicoes: { valor: number; referencia: string }[];
};

/** Indicadores que não são de um projeto só. Cada gerente vê os que criou; a diretoria vê todos. */
export function IndicadoresGerais({ indicadores, podeCriar, podeMedir }: { indicadores: Ind[]; podeCriar: boolean; podeMedir: boolean }) {
  return (
    <section className="cartao !rounded-[20px] p-5 md:p-6 mt-5">
      <h3 className="titulo text-lg">Indicadores gerais</h3>
      <p className="text-sm text-grafite">Os que valem para mais de um projeto. Os de um projeto só ficam na aba Registro dele.</p>
      <ul className="mt-4 grid md:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-5">
        {indicadores.map((i) => {
          const m = [...i.indicador_medicoes].sort((a, b) => b.referencia.localeCompare(a.referencia))[0];
          return (
            <li key={i.id}>
              <div className="flex justify-between gap-3">
                <span className="font-semibold">{i.nome}</span>
                <span className="font-semibold tabular-nums">{m ? num(m.valor, 2) : "—"}{i.unidade ? ` ${i.unidade}` : ""}</span>
              </div>
              <p className="text-xs text-grafite">
                {[i.meta !== null ? `meta ${num(i.meta, 2)}` : null, i.sentido === "menor_melhor" ? "menor é melhor" : i.sentido === "maior_melhor" ? "maior é melhor" : null, i.periodicidade, i.formula].filter(Boolean).join(" · ")}
              </p>
              {podeMedir && (
                <FormAcao acao={registrarMedicao.bind(null, null, i.id)} botao="Medir" className="mt-2 grid grid-cols-[1fr_9rem_auto] gap-2 [&>div]:mt-0">
                  <input name="valor" inputMode="decimal" placeholder="Valor" aria-label={`Medição de ${i.nome}`} />
                  <input name="referencia" type="date" aria-label="Data da medição" />
                </FormAcao>
              )}
            </li>
          );
        })}
        {!indicadores.length && <li className="text-sm text-grafite">Nenhum indicador geral criado.</li>}
      </ul>
      {podeCriar && (
        <details className="mt-5 pt-4 border-t border-linha">
          <summary className="font-semibold text-petroleo cursor-pointer hover:underline underline-offset-4">Criar indicador geral</summary>
          <FormAcao acao={criarIndicador.bind(null, null)} botao="Criar indicador" className="mt-3 max-w-3xl">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <input name="nome" placeholder="Nome" aria-label="Nome do indicador" className="col-span-2" />
              <input name="unidade" placeholder="Unidade" aria-label="Unidade" />
              <input name="meta" inputMode="decimal" placeholder="Meta" aria-label="Meta" />
              <input name="formula" placeholder="Como calcular (opcional)" aria-label="Fórmula" className="col-span-2" />
              <input name="periodicidade" placeholder="Mensal…" aria-label="Periodicidade" />
              <select name="sentido" aria-label="Sentido"><option value="maior_melhor">Maior é melhor</option><option value="menor_melhor">Menor é melhor</option><option value="neutro">Neutro</option></select>
            </div>
          </FormAcao>
        </details>
      )}
    </section>
  );
}
