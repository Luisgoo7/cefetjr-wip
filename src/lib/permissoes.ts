import type { Papel } from "./sessao";

/** O que a diretoria pode ligar/desligar por perfil. `papeis` = quem tem esse poder na regra padrão. */
export const RECURSOS = [
  { id: "status", nome: "Mudar o status do projeto", papeis: ["gerente", "cs", "cyber"] },
  { id: "projeto", nome: "Editar dados, logo e pasta do Drive", papeis: ["gerente", "cyber"] },
  { id: "escopo", nome: "Editar o escopo e as entregas", papeis: ["gerente", "cs", "cyber"] },
  { id: "documentos", nome: "Anexar escopo, contrato e documentos", papeis: ["gerente", "cyber"] },
  { id: "okrs", nome: "Criar e editar OKRs", papeis: ["gerente", "cyber"] },
  { id: "checkin", nome: "Fazer check-in de OKR", papeis: ["gerente", "cs", "cyber"] },
  { id: "diario", nome: "Registrar no Diário", papeis: ["gerente", "cs", "cyber"] },
  { id: "indicadores", nome: "Criar indicadores", papeis: ["gerente", "cyber"] },
  { id: "medicoes", nome: "Registrar medições de indicadores", papeis: ["gerente", "cs", "cyber"] },
  { id: "satisfacao", nome: "Registrar NPS, C-SAT, CES, health score e eficiência", papeis: ["cs", "cyber"] },
  { id: "cliente", nome: "Editar a aba do cliente", papeis: ["gerente", "cs", "cyber"] },
  { id: "equipe", nome: "Editar a equipe dos projetos", papeis: ["cyber"] },
  { id: "novo_projeto", nome: "Criar projetos", papeis: ["cyber"] },
  { id: "membros", nome: "Cadastrar membros e mudar papéis", papeis: ["cyber"] },
] as const satisfies { id: string; nome: string; papeis: Papel[] }[];

export type Recurso = (typeof RECURSOS)[number]["id"];
export const PAPEIS_LIMITAVEIS = ["gerente", "cs", "cyber"] as const;
