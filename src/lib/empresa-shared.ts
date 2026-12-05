// BAC_163 — partes dos dados da empresa que NÃO tocam o banco: tipos, listas e
// helpers puros. Seguro para importar em componentes de cliente (o módulo
// "@/lib/empresa" puxa o Prisma e só pode ser usado no servidor).

// ————— Tipos do formulário (/adm/empresa) —————

export type Cnae = { codigo: string; descricao: string };
export type Socio = { nome: string; qualificacao: string };

export type EmpresaForm = {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  naturezaJuridica: string;
  porte: string;
  dataAbertura: string; // YYYY-MM-DD ou ""
  capitalSocial: string; // "10000.00" ou ""
  situacaoCadastral: string;
  situacaoDesde: string; // YYYY-MM-DD ou ""
  tipoUnidade: "matriz" | "filial";
  cnaePrincipal: Cnae | null;
  cnaesSecundarias: Cnae[];
  socios: Socio[];
  emailInstitucional: string;
  telefoneInstitucional: string;
  emailPrivacidade: string;
  encarregado: string;
  municipio: string;
  uf: string;
  pais: string;
  foro: string;
  // RESTRITO
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cep: string;
};

export const PORTES = ["MEI", "ME", "EPP", "Demais"] as const;

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function dataValida(s: string): boolean {
  if (!RE_DATA.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function paraData(s: string): Date | null {
  return s && dataValida(s) ? new Date(`${s}T00:00:00.000Z`) : null;
}

export function deData(d: Date | null | undefined): string {
  return d ? d.toISOString().slice(0, 10) : "";
}

export const TIPOS_DOCUMENTO = [
  { valor: "contrato_social", label: "Contrato social" },
  { valor: "alteracao_contratual", label: "Alteração contratual" },
  { valor: "cartao_cnpj", label: "Cartão CNPJ" },
  { valor: "certidao", label: "Certidão" },
  { valor: "comprovante", label: "Comprovante" },
  { valor: "outro", label: "Outro" },
] as const;

export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number]["valor"];

export function tipoDocumentoValido(v: unknown): v is TipoDocumento {
  return TIPOS_DOCUMENTO.some((t) => t.valor === v);
}

export function tipoDocumentoLabel(v: string): string {
  return TIPOS_DOCUMENTO.find((t) => t.valor === v)?.label ?? "Outro";
}

// Situação da validade de um documento (certidões vencem).
export type SituacaoValidade = "sem" | "ok" | "vence" | "vencido";

export function situacaoValidade(
  validade: string,
  hoje: Date = new Date(),
): SituacaoValidade {
  if (!validade) return "sem";
  const fim = new Date(`${validade}T23:59:59.999Z`).getTime();
  const dias = (fim - hoje.getTime()) / 86_400_000;
  if (dias < 0) return "vencido";
  return dias <= 30 ? "vence" : "ok";
}
