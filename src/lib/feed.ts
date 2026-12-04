// Utilidades do Feed HCE (F1-5).

// Gera um slug amigavel a partir de um titulo (sem acentos, kebab-case).
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

// Formata data em pt-BR (ex.: "27 de julho de 2026").
const fmtLongo = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

export function dataLonga(d: Date): string {
  return fmtLongo.format(d);
}

// ---------------------------------------------------------------------------
// Colunas do Feed (BAC_168): tres ambientes separados, um por fonte de
// publicacao. A coluna de um artigo e derivada do campo `autor` ("Redigido
// por"), entao nao ha campo novo no banco: os textos ja publicados caem na
// coluna de quem os produziu e qualquer autor que nao seja Cris ou Gio vai
// para "Convidados".
// ---------------------------------------------------------------------------
export type ColunaSlug = "cris-leite" | "gio-gropello" | "convidados";

export type Coluna = {
  slug: ColunaSlug;
  nome: string;
  descricao: string;
  vazio: string; // mensagem quando ainda nao ha publicacoes
};

export const COLUNAS: Coluna[] = [
  {
    slug: "cris-leite",
    nome: "Coluna da chef Cris Leite",
    descricao:
      "Um espaço dedicado à gastronomia em suas diferentes expressões, reunindo conhecimentos, experiências e reflexões sobre cozinha, técnicas culinárias, receitas, ingredientes e cultura gastronômica.",
    vazio: "Em breve, as primeiras publicações da chef Cris Leite.",
  },
  {
    slug: "gio-gropello",
    nome: "Coluna do chef Gio Gropello",
    descricao:
      "Um espaço de reflexão e informação sobre o universo da alimentação, explorando temas relacionados à ciência, gastronomia, cultura, comportamento, sociedade, mercado e suas diferentes conexões.",
    vazio: "Em breve, as primeiras publicações do chef Gio Gropello.",
  },
  {
    slug: "convidados",
    nome: "Coluna de Convidados",
    descricao:
      "Um espaço aberto à participação de profissionais, pesquisadores, professores e especialistas convidados, que compartilham conhecimentos, experiências e diferentes perspectivas sobre gastronomia, alimentação, hospitalidade e temas relacionados.",
    vazio: "Em breve, as primeiras publicações dos nossos convidados.",
  },
];

function semAcento(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Coluna de um artigo a partir do "Redigido por". Outros nomes = convidados. */
export function colunaDoAutor(autor: string): ColunaSlug {
  const n = semAcento(autor);
  if (n.includes("cris leite")) return "cris-leite";
  if (n.includes("gio gropello")) return "gio-gropello";
  return "convidados";
}

export function colunaPorSlug(slug: string): Coluna | undefined {
  return COLUNAS.find((c) => c.slug === slug);
}
