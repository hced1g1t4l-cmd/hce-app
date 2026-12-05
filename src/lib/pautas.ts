// Definicoes do Radar de pautas (/adm/pautas, BAC_146).
// Publico-alvo das pautas: profissionais de cozinha e gestao.

export type PautaTema =
  | "custos"
  | "cardapio"
  | "tecnica"
  | "equipe"
  | "seguranca"
  | "operacao";

export const TEMAS: { valor: PautaTema; label: string; badge: string }[] = [
  { valor: "custos", label: "Custos e CMV", badge: "bg-emerald-100 text-emerald-800" },
  { valor: "cardapio", label: "Cardápio", badge: "bg-amber-100 text-amber-800" },
  { valor: "tecnica", label: "Técnica", badge: "bg-sky-100 text-sky-800" },
  { valor: "equipe", label: "Gestão de equipe", badge: "bg-violet-100 text-violet-800" },
  { valor: "seguranca", label: "Segurança alimentar", badge: "bg-red-100 text-red-800" },
  { valor: "operacao", label: "Operação e delivery", badge: "bg-slate-100 text-slate-700" },
];

export type PautaStatus = "ideia" | "pauta" | "producao" | "publicado" | "descartado";

export const STATUS_PAUTA: { valor: PautaStatus; label: string; badge: string }[] = [
  { valor: "ideia", label: "Ideia", badge: "bg-slate-100 text-slate-700 ring-1 ring-slate-200" },
  { valor: "pauta", label: "Pauta", badge: "bg-sky-100 text-sky-800 ring-1 ring-sky-200" },
  { valor: "producao", label: "Em produção", badge: "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-200" },
  { valor: "publicado", label: "Publicado", badge: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200" },
  { valor: "descartado", label: "Descartado", badge: "bg-slate-200 text-slate-600 ring-1 ring-slate-300" },
];

export function temaValido(v: unknown): v is PautaTema {
  return TEMAS.some((t) => t.valor === v);
}
export function statusPautaValido(v: unknown): v is PautaStatus {
  return STATUS_PAUTA.some((s) => s.valor === v);
}
export function temaInfo(v: string) {
  return TEMAS.find((t) => t.valor === v) ?? TEMAS[TEMAS.length - 1];
}
export function statusPautaInfo(v: string) {
  return STATUS_PAUTA.find((s) => s.valor === v) ?? STATUS_PAUTA[0];
}

// Chave de unicidade: "Ficha Técnica " e "ficha tecnica" sao o mesmo termo.
export function normalizarTermo(termo: string): string {
  return termo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// O Google Trends compara ate 5 termos, separados por virgula na URL: por isso
// o termo nao pode conter virgula.
export const MAX_COMPARAR = 5;

// Google Trends ja filtrado: Brasil, ultimos 12 meses, categoria Comida e
// Bebida (cat=71), em portugues.
export function urlTrends(termos: string[]): string {
  // Virgula literal entre os termos e espaco como %20: e o formato das URLs do
  // proprio Trends (URLSearchParams geraria "+" e "%2C").
  const q = termos
    .slice(0, MAX_COMPARAR)
    .map((t) => encodeURIComponent(t.trim()))
    .join(",");
  return `https://trends.google.com.br/trends/explore?date=today%2012-m&geo=BR&cat=71&hl=pt-BR&q=${q}`;
}

// Lista inicial (validar com Cris e Gio): entram como "ideia".
export const SUGESTOES_INICIAIS: { termo: string; tema: PautaTema }[] = [
  { termo: "ficha técnica", tema: "custos" },
  { termo: "CMV restaurante", tema: "custos" },
  { termo: "custo de prato", tema: "custos" },
  { termo: "precificação de cardápio", tema: "cardapio" },
  { termo: "engenharia de cardápio", tema: "cardapio" },
  { termo: "gestão de estoque restaurante", tema: "operacao" },
  { termo: "desperdício de alimentos", tema: "operacao" },
  { termo: "boas práticas de manipulação", tema: "seguranca" },
  { termo: "APPCC", tema: "seguranca" },
  { termo: "mise en place", tema: "tecnica" },
  { termo: "treinamento de equipe cozinha", tema: "equipe" },
  { termo: "delivery restaurante", tema: "operacao" },
];
