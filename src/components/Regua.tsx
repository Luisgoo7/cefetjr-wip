/**
 * Régua de escopo — assinatura visual do WIP.
 * Uma régua técnica do início ao término do projeto: cada entrega é um marco no seu prazo,
 * colorido pelo status; a faixa preenchida é o % de avanço; a linha vertical é "hoje".
 */
export type ItemRegua = { id: number; titulo: string; prazo: string | null; status: string; tipo?: string };

const COR: Record<string, string> = {
  concluido: "var(--ok)",
  em_andamento: "var(--petroleo)",
  atrasado: "var(--sinal)",
  nao_iniciado: "var(--grafite)",
  cancelado: "var(--linha)",
};

const dia = (s: string) => new Date(s + "T12:00:00").getTime();

export function Regua({
  itens,
  inicio,
  termino,
  avanco,
  compacta = false,
}: {
  itens: ItemRegua[];
  inicio?: string | null;
  termino?: string | null;
  avanco?: number | null;
  compacta?: boolean;
}) {
  const entregas = itens.filter((i) => i.tipo !== "macroetapa");
  // eslint-disable-next-line react-hooks/purity -- componente de servidor, renderizado por requisição
  const hoje = Date.now();
  const prazos = entregas.map((i) => i.prazo).filter(Boolean).map((p) => dia(p!));
  const ini = inicio ? dia(inicio) : prazos.length ? Math.min(...prazos, hoje) : null;
  let fim = termino ? dia(termino) : prazos.length ? Math.max(...prazos) : null;
  if (ini !== null && fim !== null && fim <= ini) fim = ini + 86400000 * 30;
  const pos = (t: number) => (ini === null || fim === null ? 0 : Math.min(100, Math.max(0, ((t - ini) / (fim - ini)) * 100)));
  const altura = compacta ? 22 : 40;

  if (!entregas.length) {
    return (
      <div className="flex items-center gap-2" style={{ height: altura }}>
        <span className="flex-1 border-t border-dashed border-linha" />
        <span className="rotulo">sem escopo</span>
      </div>
    );
  }

  const atrasado = (i: ItemRegua) =>
    i.status === "atrasado" || (i.prazo && !["concluido", "cancelado"].includes(i.status) && dia(i.prazo) < hoje);

  return (
    <div className="relative select-none" style={{ height: altura }} role="img"
      aria-label={`Escopo: ${entregas.filter((i) => i.status === "concluido").length} de ${entregas.length} entregas concluídas${entregas.some(atrasado) ? `, ${entregas.filter(atrasado).length} atrasada(s)` : ""}`}>
      {/* trilho + avanço */}
      <div className="absolute left-0 right-0 bottom-[6px] h-[3px] bg-linha rounded" />
      <div className="absolute left-0 bottom-[6px] h-[3px] bg-ok rounded transition-[width] duration-500" style={{ width: `${avanco ?? 0}%` }} />
      {/* marcas de régua a cada 5% */}
      {!compacta &&
        Array.from({ length: 21 }).map((_, k) => (
          <span key={k} className="absolute bottom-[9px] w-px bg-grafite/40"
            style={{ left: `${k * 5}%`, height: k % 4 === 0 ? 9 : 5 }} />
        ))}
      {/* hoje */}
      {ini !== null && fim !== null && hoje >= ini && hoje <= fim && (
        <span className="absolute top-0 bottom-0 w-px bg-erro/70" style={{ left: `${pos(hoje)}%` }} title="Hoje">
          {!compacta && <span className="rotulo !text-erro absolute -top-1 left-1">hoje</span>}
        </span>
      )}
      {/* entregas */}
      {entregas.map((i) => {
        const left = i.prazo ? pos(dia(i.prazo)) : 100;
        const cor = atrasado(i) ? COR.atrasado : COR[i.status] ?? COR.nao_iniciado;
        const tam = compacta ? 9 : 12;
        return (
          <span key={i.id} title={`${i.titulo}${i.prazo ? " · " + new Date(i.prazo + "T12:00:00").toLocaleDateString("pt-BR") : ""}${atrasado(i) ? " · atrasada" : ""}`}
            className="absolute rotate-45 border-2 transition-colors duration-300"
            style={{
              left: `calc(${left}% - ${tam / 2}px)`, bottom: 7 - tam / 2 + 1, width: tam, height: tam,
              borderColor: cor, background: i.status === "concluido" ? cor : "var(--folha)",
            }} />
        );
      })}
    </div>
  );
}
