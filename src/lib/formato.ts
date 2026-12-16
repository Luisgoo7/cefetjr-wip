/** O servidor roda em UTC: sem isto os horários saem 3h adiantados. */
const timeZone = "America/Sao_Paulo";

export const data = (s?: string | null) => (s ? new Date(s.length === 10 ? s + "T12:00:00" : s).toLocaleDateString("pt-BR", { timeZone }) : "—");
export const dataHora = (s?: string | null) =>
  s ? new Date(s).toLocaleString("pt-BR", { timeZone, day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
export const num = (v?: number | string | null, casas = 0) =>
  v === null || v === undefined || v === "" ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: casas });

export const COR_STATUS: Record<string, string> = {
  "Em andamento": "bg-traco-claro text-traco",
  Finalizado: "bg-ok/15 text-ok",
  Fidelizado: "bg-ok/25 text-ok",
  Paralisado: "bg-sinal/20 text-[#8a6200]",
  Cancelado: "bg-erro/10 text-erro",
  "Venda cancelada": "bg-erro/10 text-erro",
};

export const STATUS_PROJETO = ["Em andamento", "Paralisado", "Finalizado", "Fidelizado", "Cancelado", "Venda cancelada"];
