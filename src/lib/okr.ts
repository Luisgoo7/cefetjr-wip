/** Regras de progresso e gamificação dos OKRs (XP, nível, conquistas, sequência semanal). */

export type KR = {
  id: number; objetivo_id: number; titulo: string; unidade: string | null;
  valor_inicial: number; meta: number; valor_atual: number | null; peso: number; prazo: string | null; created_at?: string;
};
export type Objetivo = { id: number; titulo: string; descricao: string | null; periodo: string | null };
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

const MARCOS = [25, 50, 75, 100];
const XP_CHECKIN = 10;
const XP_MARCO: Record<number, number> = { 25: 20, 50: 20, 75: 20, 100: 50 };
const XP_OBJETIVO = 100;
const NIVEIS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];
export const NOME_NIVEL = ["Kickoff", "Diagnóstico", "Em ritmo", "Tração", "Alta performance", "Referência", "Case de sucesso", "Lenda", "Lenda II", "Lenda III"];

/** Semana ISO "aaaa-ss" */
function semana(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const ano = t.getUTCFullYear();
  const s = Math.ceil(((t.getTime() - Date.UTC(ano, 0, 1)) / 86400000 + 1) / 7);
  return `${ano}-${String(s).padStart(2, "0")}`;
}

export type Conquista = { chave: string; nome: string; descricao: string; ganha: boolean; icone: string };

export function gamificacao(objetivos: Objetivo[], krs: KR[], checkins: Checkin[], agora = new Date()) {
  // maior progresso já atingido em cada KR (marcos não "somem" se o valor cair depois)
  const pico = new Map<number, number>();
  for (const k of krs) pico.set(k.id, progresso(k.valor_inicial, k.meta, k.valor_atual));
  for (const c of checkins) {
    const k = krs.find((x) => x.id === c.kr_id);
    if (k) pico.set(k.id, Math.max(pico.get(k.id) ?? 0, progresso(k.valor_inicial, k.meta, c.valor)));
  }

  let xp = checkins.length * XP_CHECKIN;
  for (const p of pico.values()) for (const m of MARCOS) if (p >= m) xp += XP_MARCO[m];
  const objCompletos = objetivos.filter((o) => {
    const ks = krs.filter((k) => k.objetivo_id === o.id);
    return ks.length && progressoObjetivo(ks) >= 100;
  });
  xp += objCompletos.length * XP_OBJETIVO;

  let nivel = 0;
  while (nivel + 1 < NIVEIS.length && xp >= NIVEIS[nivel + 1]) nivel++;
  const base = NIVEIS[nivel];
  const proximo = NIVEIS[nivel + 1] ?? null;
  const pctNivel = proximo ? ((xp - base) / (proximo - base)) * 100 : 100;

  // sequência de semanas seguidas com check-in (contando a atual ou a anterior)
  const semanas = new Set(checkins.map((c) => semana(new Date(c.registrado_em))));
  let seq = 0;
  const d = new Date(agora);
  if (!semanas.has(semana(d))) d.setDate(d.getDate() - 7);
  while (semanas.has(semana(d))) { seq++; d.setDate(d.getDate() - 7); }

  const pessoas = new Set(checkins.map((c) => c.registrado_por).filter(Boolean)).size;
  const picos = [...pico.values()];
  const conquistas: Conquista[] = [
    { chave: "primeiro", icone: "▲", nome: "Primeiro passo", descricao: "Primeiro check-in registrado", ganha: checkins.length > 0 },
    { chave: "meio", icone: "◐", nome: "Meio caminho", descricao: "Um KR passou de 50%", ganha: picos.some((p) => p >= 50) },
    { chave: "kr", icone: "◆", nome: "KR batido", descricao: "Um resultado-chave chegou a 100%", ganha: picos.some((p) => p >= 100) },
    { chave: "objetivo", icone: "★", nome: "Objetivo conquistado", descricao: "Todos os KRs de um objetivo batidos", ganha: objCompletos.length > 0 },
    { chave: "constancia", icone: "≋", nome: "Constância", descricao: "3 semanas seguidas com check-in", ganha: seq >= 3 },
    { chave: "time", icone: "◎", nome: "Time engajado", descricao: "3 pessoas diferentes fizeram check-in", ganha: pessoas >= 3 },
    { chave: "verde", icone: "✓", nome: "Tudo verde", descricao: "Todos os KRs acima de 70%", ganha: krs.length > 0 && krs.every((k) => progresso(k.valor_inicial, k.meta, k.valor_atual) >= 70) },
  ];

  return { xp, nivel: nivel + 1, nomeNivel: NOME_NIVEL[nivel], proximo, faltam: proximo ? proximo - xp : 0, pctNivel, sequencia: seq, conquistas, pico };
}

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
