// Libera um item do backlog para homologação a partir da linha de comando.
// Faz o mesmo que o botão "Liberar para homologação" do /adm/backlog (use depois
// de enviar o ramo hml/bac-NNN ao GitHub). Registra o evento no histórico.
//
// Uso:  node --env-file=.env scripts/hml-liberar.mjs BAC_170 [--caminho=/adm/pautas] [--autor="Nome"]
//       --caminho: página que o link "Abrir homologação" abre (padrão: a home).
//
// Antes de mexer no banco, confere no GitHub se o ramo existe e tem commits a
// mais que main (mesma regra da API). Usa GITHUB_TOKEN, se houver no ambiente;
// senão, o GitHub CLI (`gh`) já autenticado. Sem como verificar, recusa.
//
// Segurança: não imprime variáveis de ambiente, token nem conexão com o banco.

import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const REPO = process.env.GITHUB_REPO?.trim() || "hced1g1t4l-cmd/hce-app";
const BASE = process.env.GITHUB_BASE_BRANCH?.trim() || "main";

const args = process.argv.slice(2);
const opcao = (nome) =>
  args.find((a) => a.startsWith(`--${nome}=`))?.slice(nome.length + 3).trim() || null;
const m = /^BAC_(\d{1,6})$/i.exec(args.find((a) => !a.startsWith("--")) ?? "");
if (!m) {
  console.error(
    "Uso: node --env-file=.env scripts/hml-liberar.mjs BAC_NNN [--caminho=/adm/pautas] [--autor=\"Nome\"]",
  );
  process.exit(1);
}
const num = Number(m[1]);
const codigo = `BAC_${String(num).padStart(3, "0")}`;
const autor = opcao("autor") || "Cursor (agente)";
// Mesma regra de src/lib/backlog.ts (caminhoValido): caminho do próprio site.
const caminho = opcao("caminho");
if (caminho && !/^\/(?!\/)[A-Za-z0-9/_\-.~?=&%#]*$/.test(caminho)) {
  console.error("Página inválida. Use um caminho do site, ex.: /adm/pautas.");
  process.exit(1);
}

// Devolve { aFrente } ou lança erro com mensagem clara.
async function compararNoGithub(ramo) {
  const caminho = `repos/${REPO}/compare/${BASE}...${ramo}`;
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    const r = await fetch(`https://api.github.com/${caminho}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "hce-hml-liberar",
      },
    });
    if (r.status === 404) throw new Error(`O ramo ${ramo} não existe no GitHub.`);
    if (!r.ok) throw new Error(`GitHub respondeu ${r.status} ao verificar o ramo.`);
    const j = await r.json();
    return { aFrente: j.ahead_by ?? 0 };
  }
  try {
    const saida = execFileSync("gh", ["api", caminho, "--jq", ".ahead_by"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { aFrente: Number(saida.trim()) || 0 };
  } catch (e) {
    const msg = String(e?.stderr ?? "");
    if (/404|Not Found/i.test(msg)) throw new Error(`O ramo ${ramo} não existe no GitHub.`);
    throw new Error(
      "Não foi possível verificar o ramo no GitHub (sem GITHUB_TOKEN e o `gh` falhou).",
    );
  }
}

const prisma = new PrismaClient();
try {
  // Mesmo critério do painel: código = posição por data de criação.
  const itens = await prisma.backlogItem.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      titulo: true,
      status: true,
      ramoHml: true,
      cicloHml: true,
      caminhoHml: true,
    },
  });
  const item = itens[num - 1];
  if (!item) throw new Error(`Item ${codigo} não encontrado.`);

  const ramo = item.ramoHml ?? `hml/bac-${String(num).padStart(3, "0")}`;
  const { aFrente } = await compararNoGithub(ramo);
  if (aFrente === 0) {
    throw new Error(`O ramo ${ramo} não tem nenhuma alteração em relação a ${BASE}.`);
  }

  if (!["aberto", "em_andamento", "em_ajustes"].includes(item.status)) {
    throw new Error(`Status atual "${item.status}" não permite liberar para homologação.`);
  }

  const ciclo = item.cicloHml + 1;
  const r = await prisma.backlogItem.updateMany({
    where: { id: item.id, status: item.status },
    data: {
      status: "em_homologacao",
      ramoHml: ramo,
      cicloHml: ciclo,
      caminhoHml: caminho ?? item.caminhoHml ?? null,
    },
  });
  if (r.count === 0) throw new Error("O item mudou de status durante a operação.");
  await prisma.backlogEvento.create({
    data: {
      itemId: item.id,
      tipo: "liberado_homologacao",
      ciclo,
      detalhe: `Ramo ${ramo} (${aFrente} commit(s) a mais que ${BASE})${caminho ? ` · página ${caminho}` : ""}`,
      autorNome: autor,
    },
  });
  console.log(`OK: ${codigo} em homologação (ciclo ${ciclo}, ramo ${ramo}, ${aFrente} commit(s)).`);
} catch (e) {
  console.error("Erro:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
