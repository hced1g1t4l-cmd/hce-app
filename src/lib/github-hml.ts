import { ramoValido } from "@/lib/backlog";

// Cliente minimo da API do GitHub para o fluxo de homologacao do /adm/backlog.
//
// Como funciona o ambiente de homologacao:
//  - cada item do backlog tem um ramo git `hml/bac-NNN`;
//  - a Vercel publica cada ramo como um "preview" (copia completa do site, com
//    URL propria). A URL vem da API de Deployments do GitHub (a integracao
//    Vercel<->GitHub registra la o `environment_url`);
//  - "Homologado" faz o merge do ramo em `main` (a Vercel publica em producao).
//
// Segredo: GITHUB_TOKEN (fine-grained, so este repositorio) fica nas variaveis
// de ambiente da Vercel. Nunca e logado nem devolvido ao navegador.

const API = "https://api.github.com";

export function configGithub() {
  const token = process.env.GITHUB_TOKEN?.trim() || "";
  const repo = process.env.GITHUB_REPO?.trim() || "hced1g1t4l-cmd/hce-app";
  const base = process.env.GITHUB_BASE_BRANCH?.trim() || "main";
  return { token, repo, base, ok: Boolean(token) };
}

async function gh(
  caminho: string,
  init: RequestInit = {},
): Promise<Response> {
  const { token } = configGithub();
  return fetch(`${API}${caminho}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "hce-adm-homologacao",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

// Diagnostico da configuracao para o /adm/homologacao. Nunca devolve o valor
// do token: so se existe, o tamanho e a resposta do GitHub (codigo HTTP).
export async function diagnosticoGithub() {
  const { token, repo, base } = configGithub();
  const nomesGithub = Object.keys(process.env)
    .filter((k) => k.toUpperCase().includes("GITHUB"))
    .sort();
  let respostaRepo: number | null = null;
  if (token) {
    try {
      respostaRepo = (await gh(`/repos/${repo}`)).status;
    } catch {
      respostaRepo = null;
    }
  }
  return {
    ambiente: process.env.VERCEL_ENV ?? "local",
    commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || null,
    tokenPresente: Boolean(token),
    tamanhoToken: token.length,
    prefixoValido: token.startsWith("github_pat_") || token.startsWith("ghp_"),
    nomesGithub,
    repo,
    base,
    respostaRepo,
  };
}

export type Preview = {
  /** O ramo existe no GitHub? null = nao foi possivel verificar. */
  ramoExiste: boolean | null;
  url: string | null;
  /** pendente = compilando; pronto; falhou; sem_deploy = a Vercel ainda nao criou */
  estado: "pendente" | "pronto" | "falhou" | "sem_deploy" | "indisponivel";
};

// Estado e URL do preview (Vercel) de um ramo de homologacao.
export async function previewDoRamo(ramo: string): Promise<Preview> {
  const { ok, repo } = configGithub();
  if (!ok || !ramoValido(ramo)) {
    return { ramoExiste: null, url: null, estado: "indisponivel" };
  }
  try {
    const rRamo = await gh(
      `/repos/${repo}/branches/${ramo}`,
    );
    if (rRamo.status === 404) {
      return { ramoExiste: false, url: null, estado: "sem_deploy" };
    }
    if (!rRamo.ok) {
      return { ramoExiste: null, url: null, estado: "indisponivel" };
    }
    // A Vercel registra o deployment com ref = SHA do commit (nao o nome do
    // ramo); por isso a busca e pelo commit mais recente do ramo.
    const { commit } = (await rRamo.json()) as { commit?: { sha?: string } };
    if (!commit?.sha) {
      return { ramoExiste: true, url: null, estado: "indisponivel" };
    }

    const rDep = await gh(
      `/repos/${repo}/deployments?sha=${commit.sha}&per_page=5`,
    );
    if (!rDep.ok) return { ramoExiste: true, url: null, estado: "indisponivel" };
    const deps = (await rDep.json()) as { id: number }[];
    // Do mais recente para o mais antigo: o primeiro com status conclusivo vale.
    for (const d of deps) {
      const rSt = await gh(
        `/repos/${repo}/deployments/${d.id}/statuses?per_page=1`,
      );
      if (!rSt.ok) continue;
      const [st] = (await rSt.json()) as {
        state: string;
        environment_url?: string;
        target_url?: string;
      }[];
      if (!st) return { ramoExiste: true, url: null, estado: "pendente" };
      const url = st.environment_url || st.target_url || null;
      if (st.state === "success") {
        return { ramoExiste: true, url, estado: "pronto" };
      }
      if (st.state === "failure" || st.state === "error") {
        return { ramoExiste: true, url, estado: "falhou" };
      }
      return { ramoExiste: true, url, estado: "pendente" };
    }
    return { ramoExiste: true, url: null, estado: "sem_deploy" };
  } catch {
    return { ramoExiste: null, url: null, estado: "indisponivel" };
  }
}

export type ComparacaoRamo =
  | { ok: true; aFrente: number; atras: number }
  | { ok: false; motivo: "sem_token" | "ramo_ausente" | "erro"; mensagem: string };

// Compara o ramo de homologacao com a base (main): quantos commits ele tem a
// mais (aFrente) e a menos (atras). Liberar exige aFrente > 0.
export async function compararRamo(ramo: string): Promise<ComparacaoRamo> {
  const { ok, repo, base } = configGithub();
  if (!ok) {
    return {
      ok: false,
      motivo: "sem_token",
      mensagem: "GITHUB_TOKEN não configurado na Vercel; não dá para verificar o ramo.",
    };
  }
  if (!ramoValido(ramo)) {
    return { ok: false, motivo: "erro", mensagem: "Nome de ramo inválido." };
  }
  try {
    const r = await gh(`/repos/${repo}/compare/${base}...${ramo}`);
    if (r.status === 404) {
      return {
        ok: false,
        motivo: "ramo_ausente",
        mensagem: `O ramo ${ramo} ainda não existe no GitHub. Envie as alterações para esse ramo antes de liberar.`,
      };
    }
    if (!r.ok) {
      return {
        ok: false,
        motivo: "erro",
        mensagem: `Não foi possível verificar o ramo no GitHub (resposta ${r.status}). Tente novamente.`,
      };
    }
    const j = (await r.json()) as { ahead_by?: number; behind_by?: number };
    return { ok: true, aFrente: j.ahead_by ?? 0, atras: j.behind_by ?? 0 };
  } catch {
    return {
      ok: false,
      motivo: "erro",
      mensagem: "Falha de conexão com o GitHub ao verificar o ramo. Tente novamente.",
    };
  }
}

export type ResultadoMerge =
  | { ok: true; sha: string | null; jaIncorporado: boolean }
  | { ok: false; motivo: "sem_token" | "ramo_ausente" | "conflito" | "erro"; mensagem: string };

// Merge do ramo de homologacao em `main`. Idempotente: se ja foi incorporado
// (204), devolve ok. Recusa qualquer ramo fora do padrao `hml/...`.
export async function mergearRamo(
  ramo: string,
  mensagem: string,
): Promise<ResultadoMerge> {
  const { ok, repo, base } = configGithub();
  if (!ok) {
    return {
      ok: false,
      motivo: "sem_token",
      mensagem:
        "GITHUB_TOKEN não configurado na Vercel. Configure o token e tente publicar novamente.",
    };
  }
  if (!ramoValido(ramo)) {
    return { ok: false, motivo: "erro", mensagem: "Nome de ramo inválido." };
  }
  try {
    const r = await gh(`/repos/${repo}/merges`, {
      method: "POST",
      body: JSON.stringify({
        base,
        head: ramo,
        commit_message: mensagem.slice(0, 250),
      }),
    });
    if (r.status === 201) {
      const j = (await r.json()) as { sha?: string };
      return { ok: true, sha: j.sha ?? null, jaIncorporado: false };
    }
    if (r.status === 204) return { ok: true, sha: null, jaIncorporado: true };
    if (r.status === 404) {
      return {
        ok: false,
        motivo: "ramo_ausente",
        mensagem: `O ramo ${ramo} não existe no GitHub (ou já foi removido). Envie o ramo e tente de novo.`,
      };
    }
    if (r.status === 409) {
      return {
        ok: false,
        motivo: "conflito",
        mensagem: `Conflito ao juntar ${ramo} com ${base}. Atualize o ramo com as mudanças de ${base}, resolva o conflito e libere para homologação de novo.`,
      };
    }
    const txt = await r.text().catch(() => "");
    return {
      ok: false,
      motivo: "erro",
      mensagem: `GitHub respondeu ${r.status}. ${txt.slice(0, 200)}`,
    };
  } catch {
    return {
      ok: false,
      motivo: "erro",
      mensagem: "Falha de conexão com o GitHub. Tente novamente.",
    };
  }
}

// Remove o ramo de homologacao depois de publicado (best effort).
export async function removerRamo(ramo: string): Promise<void> {
  const { ok, repo } = configGithub();
  if (!ok || !ramoValido(ramo)) return;
  try {
    await gh(`/repos/${repo}/git/refs/heads/${ramo}`, { method: "DELETE" });
  } catch {
    /* ramo orfao nao atrapalha */
  }
}
