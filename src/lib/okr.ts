/** Regras de progresso dos OKRs. */

export type KR = {
  id: number; objetivo_id: number; titulo: string; unidade: string | null;
  valor_inicial: number; meta: number; valor_atual: number | null; peso: number; prazo: string | null; created_at?: string;
};
export type Objetivo = { id: number; titulo: string; descricao: string | null; periodo: string | null; pipefy_card_id?: string | null };
export type Checkin = {
  id: number; kr_id: number; valor: number; comentario: string | null; confianca: number | null;
  registrado_em: string; registrado_por: number | null; membros?: { nome: string } | null;
};

export const progresso = (ini: number, meta: number, atual: number | null) =>
  atual === null || Number(meta) === Number(ini)
    ? 0
    : Math.max(0, Math.min(100, (100 * (Number(atual) - Number(ini))) / (Number(meta) - Number(ini))));

export const progressoObjetivo = (krs: KR[]) => {
  const soma = krs.reduce((a, k) => a + Number(k.peso), 0);
  return soma ? krs.reduce((a, k) => a + progresso(k.valor_inicial, k.meta, k.valor_atual) * Number(k.peso), 0) / soma : 0;
};

/** Cor do KR pelo progresso × tempo decorrido até o prazo */
export function ritmo(k: KR, criadoEm?: string) {
  const p = progresso(k.valor_inicial, k.meta, k.valor_atual);
  if (p >= 100) return { cor: "var(--ok)", rotulo: "Batido" };
  if (!k.prazo) return { cor: p >= 50 ? "var(--traco)" : "var(--petroleo)", rotulo: "Em andamento" };
  const fim = new Date(k.prazo + "T23:59:59").getTime();
  const ini = criadoEm ? new Date(criadoEm).getTime() : fim - 90 * 86400000;
  const esperado = Math.max(0, Math.min(100, ((Date.now() - ini) / (fim - ini)) * 100));
  if (Date.now() > fim) return { cor: "var(--erro)", rotulo: "Prazo vencido" };
  if (p + 15 < esperado) return { cor: "var(--sinal)", rotulo: "Atrás do ritmo" };
  return { cor: "var(--traco)", rotulo: "No ritmo" };
}
