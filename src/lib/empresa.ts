import { prisma } from "@/lib/db";
import { validarCnpj, soDigitos } from "@/lib/documento";
import { UF_VALIDOS, ESTADO_NA } from "@/lib/localidades";
import { EMPRESA } from "@/lib/site";
import {
  dataValida,
  type Cnae,
  type EmpresaForm,
  type Socio,
} from "@/lib/empresa-shared";

export * from "@/lib/empresa-shared";

// BAC_163 — Dados cadastrais da empresa: fonte única da identidade jurídica.
//
// PRIVACIDADE DO ENDEREÇO: logradouro, número, complemento, bairro e CEP são
// restritos ao /adm. A leitura pública (`getEmpresaPublica`) usa `select`
// explícito e NUNCA inclui esses campos; o tipo `EmpresaPublica` também não os
// tem. Não use `getEmpresaAdm` fora de páginas/rotas protegidas por login.

export const EMPRESA_ID = "empresa";

// ————— Leitura pública (Termos de Uso, Aviso de Privacidade) —————

export type EmpresaPublica = {
  nomeFantasia: string;
  razaoSocial: string;
  cnpj: string;
  cidadeUf: string; // "Município/UF" — o máximo de localização que é público
  pais: string;
  foro: string;
  emailContato: string;
  emailPrivacidade: string;
  encarregado: string;
};

const SELECT_PUBLICO = {
  razaoSocial: true,
  nomeFantasia: true,
  cnpj: true,
  municipio: true,
  uf: true,
  pais: true,
  foro: true,
  emailInstitucional: true,
  emailPrivacidade: true,
  encarregado: true,
} as const;

// Lê do banco; sem registro (ou banco indisponível), usa os valores padrão de
// `EMPRESA` em site.ts, para os documentos legais nunca ficarem em branco.
export async function getEmpresaPublica(): Promise<EmpresaPublica> {
  try {
    const r = await prisma.empresaDados.findUnique({
      where: { id: EMPRESA_ID },
      select: SELECT_PUBLICO,
    });
    if (!r) return EMPRESA;
    return {
      razaoSocial: r.razaoSocial || EMPRESA.razaoSocial,
      nomeFantasia: r.nomeFantasia || EMPRESA.nomeFantasia,
      cnpj: r.cnpj || EMPRESA.cnpj,
      cidadeUf: r.municipio && r.uf ? `${r.municipio}/${r.uf}` : EMPRESA.cidadeUf,
      pais: r.pais || EMPRESA.pais,
      foro: r.foro || EMPRESA.foro,
      emailContato: r.emailInstitucional || EMPRESA.emailContato,
      emailPrivacidade: r.emailPrivacidade || EMPRESA.emailPrivacidade,
      encarregado: r.encarregado,
    };
  } catch (e) {
    console.error("[empresa] falha ao ler dados públicos:", (e as Error)?.message);
    return EMPRESA;
  }
}

// Campos de endereço restrito (usados para auditar sem gravar o valor no log).
export const CAMPOS_ENDERECO_RESTRITO = [
  "logradouro",
  "numero",
  "complemento",
  "bairro",
  "cep",
] as const;

// ————— Validação —————

const RE_CNAE = /^\d{2}\.\d{2}-\d-\d{2}$/;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RE_TEL = /^[0-9()+\-.\s]{0,30}$/;

export function formatarCnpj(entrada: string): string {
  const d = soDigitos(entrada);
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

export function formatarCep(entrada: string): string {
  const d = soDigitos(entrada);
  return d.replace(/^(\d{5})(\d{3})$/, "$1-$2");
}

// Texto: aparado, sem caracteres de controle, com limite de tamanho.
function texto(v: unknown, max: number): string | null {
  if (v == null) return "";
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return t.length <= max ? t : null;
}

export type ResultadoValidacao =
  | { ok: true; dados: EmpresaForm }
  | { ok: false; error: string };

export function validarEmpresa(b: Record<string, unknown>): ResultadoValidacao {
  const erro = (error: string): ResultadoValidacao => ({ ok: false, error });
  const t = (k: string, max: number, rotulo: string, obrigatorio = false) => {
    const v = texto(b[k], max);
    if (v === null) return { err: `${rotulo}: texto inválido ou maior que ${max} caracteres.` };
    if (obrigatorio && !v) return { err: `${rotulo} é obrigatório.` };
    return { v };
  };

  const campos: Record<string, string> = {};
  const lista: [string, number, string, boolean][] = [
    ["razaoSocial", 200, "Razão social", true],
    ["nomeFantasia", 120, "Nome fantasia", true],
    ["naturezaJuridica", 120, "Natureza jurídica", false],
    ["porte", 40, "Porte", false],
    ["situacaoCadastral", 60, "Situação cadastral", false],
    ["encarregado", 120, "Encarregado(a)", false],
    ["municipio", 80, "Município", true],
    ["pais", 60, "País", true],
    ["foro", 160, "Foro", true],
    ["logradouro", 150, "Logradouro", false],
    ["numero", 20, "Número", false],
    ["complemento", 80, "Complemento", false],
    ["bairro", 80, "Bairro", false],
  ];
  for (const [k, max, rotulo, obr] of lista) {
    const r = t(k, max, rotulo, obr);
    if ("err" in r) return erro(r.err as string);
    campos[k] = r.v as string;
  }

  const cnpj = texto(b.cnpj, 30);
  if (!cnpj || !validarCnpj(cnpj)) return erro("CNPJ inválido. Confira os dígitos.");

  const uf = (texto(b.uf, 3) ?? "").toUpperCase();
  if (!uf || uf === ESTADO_NA || !UF_VALIDOS.has(uf)) return erro("UF inválida.");

  const tipoUnidade = b.tipoUnidade === "filial" ? "filial" : "matriz";

  const dataAbertura = texto(b.dataAbertura, 10) ?? "";
  if (dataAbertura && !dataValida(dataAbertura)) return erro("Data de abertura inválida.");
  const situacaoDesde = texto(b.situacaoDesde, 10) ?? "";
  if (situacaoDesde && !dataValida(situacaoDesde)) return erro("Data da situação cadastral inválida.");

  // Capital social: aceita "10000.00" (ponto) — o formulário já normaliza.
  let capitalSocial = "";
  const cap = texto(b.capitalSocial, 20);
  if (cap === null) return erro("Capital social inválido.");
  if (cap) {
    if (!/^\d{1,13}(\.\d{1,2})?$/.test(cap)) return erro("Capital social inválido.");
    capitalSocial = Number(cap).toFixed(2);
  }

  const cnae = (c: unknown, rotulo: string): Cnae | string => {
    if (!c || typeof c !== "object") return `${rotulo} inválida.`;
    const o = c as Record<string, unknown>;
    const codigo = texto(o.codigo, 12);
    const descricao = texto(o.descricao, 200);
    if (!codigo || !RE_CNAE.test(codigo)) {
      return `${rotulo}: código "${String(o.codigo ?? "")}" fora do formato 00.00-0-00.`;
    }
    if (descricao === null) return `${rotulo}: descrição muito longa.`;
    return { codigo, descricao };
  };

  let cnaePrincipal: Cnae | null = null;
  const cp = b.cnaePrincipal as Record<string, unknown> | null | undefined;
  if (cp && typeof cp === "object" && texto(cp.codigo, 12)) {
    const r = cnae(cp, "CNAE principal");
    if (typeof r === "string") return erro(r);
    cnaePrincipal = r;
  }

  const sec = b.cnaesSecundarias ?? [];
  if (!Array.isArray(sec) || sec.length > 60) return erro("CNAEs secundárias inválidas (máximo 60).");
  const cnaesSecundarias: Cnae[] = [];
  const vistos = new Set<string>(cnaePrincipal ? [cnaePrincipal.codigo] : []);
  for (const c of sec) {
    const r = cnae(c, "CNAE secundária");
    if (typeof r === "string") return erro(r);
    if (vistos.has(r.codigo)) continue; // ignora repetidas
    vistos.add(r.codigo);
    cnaesSecundarias.push(r);
  }

  const so = b.socios ?? [];
  if (!Array.isArray(so) || so.length > 30) return erro("Quadro societário inválido (máximo 30).");
  const socios: Socio[] = [];
  for (const s of so) {
    if (!s || typeof s !== "object") return erro("Sócio inválido.");
    const o = s as Record<string, unknown>;
    const nome = texto(o.nome, 120);
    const qualificacao = texto(o.qualificacao, 80);
    if (!nome) return erro("Todo sócio precisa de nome.");
    if (qualificacao === null) return erro("Qualificação do sócio muito longa.");
    socios.push({ nome, qualificacao });
  }

  const emailInstitucional = texto(b.emailInstitucional, 160) ?? "";
  const emailPrivacidade = texto(b.emailPrivacidade, 160) ?? "";
  if (emailInstitucional && !RE_EMAIL.test(emailInstitucional)) return erro("E-mail institucional inválido.");
  if (emailPrivacidade && !RE_EMAIL.test(emailPrivacidade)) return erro("E-mail de privacidade inválido.");
  const telefoneInstitucional = texto(b.telefoneInstitucional, 30) ?? "";
  if (!RE_TEL.test(telefoneInstitucional)) return erro("Telefone inválido.");

  let cep = texto(b.cep, 12) ?? "";
  if (cep) {
    if (soDigitos(cep).length !== 8) return erro("CEP inválido (8 dígitos).");
    cep = formatarCep(cep);
  }

  return {
    ok: true,
    dados: {
      razaoSocial: campos.razaoSocial,
      nomeFantasia: campos.nomeFantasia,
      cnpj: formatarCnpj(cnpj),
      naturezaJuridica: campos.naturezaJuridica,
      porte: campos.porte,
      dataAbertura,
      capitalSocial,
      situacaoCadastral: campos.situacaoCadastral,
      situacaoDesde,
      tipoUnidade,
      cnaePrincipal,
      cnaesSecundarias,
      socios,
      emailInstitucional,
      telefoneInstitucional,
      emailPrivacidade,
      encarregado: campos.encarregado,
      municipio: campos.municipio,
      uf,
      pais: campos.pais,
      foro: campos.foro,
      logradouro: campos.logradouro,
      numero: campos.numero,
      complemento: campos.complemento,
      bairro: campos.bairro,
      cep,
    },
  };
}

// ————— Documentos —————

// Chave do objeto no R2. Prefixo próprio ("empresa/"), fora das pastas da
// biblioteca de mídia, para nunca ser servido pela rota pública /api/midia.
export const PREFIXO_KEY_EMPRESA = "empresa/";

export function keyEmpresaValida(key: unknown): key is string {
  return (
    typeof key === "string" &&
    /^empresa\/[a-f0-9-]{36}-[a-zA-Z0-9._-]+$/.test(key)
  );
}

export function textoLivre(v: unknown, max: number): string | null {
  return texto(v, max);
}

