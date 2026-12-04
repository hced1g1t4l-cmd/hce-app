// Libera um item do backlog para homologação a partir da linha de comando.
// Faz o mesmo que o botão "Liberar para homologação" do /adm/backlog (use depois
// de enviar o ramo hml/bac-NNN ao GitHub). Registra o evento no histórico.
//
// Uso:  node --env-file=.env scripts/hml-liberar.mjs BAC_170 [autor]
//
// Segurança: não imprime variáveis de ambiente nem a conexão com o banco.

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const [, , codigoArg, autorArg] = process.argv;
const m = /^BAC_(\d{1,6})$/i.exec(codigoArg ?? "");
if (!m) {
  console.error("Uso: node --env-file=.env scripts/hml-liberar.mjs BAC_NNN [autor]");
  process.exit(1);
}
const num = Number(m[1]);
const autor = autorArg?.trim() || "Cursor (agente)";

try {
  // Mesmo critério do painel: código = posição por data de criação.
  const itens = await prisma.backlogItem.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, titulo: true, status: true, ramoHml: true, cicloHml: true },
  });
  const item = itens[num - 1];
  if (!item) throw new Error(`Item BAC_${String(num).padStart(3, "0")} não encontrado.`);
  if (!["aberto", "em_andamento", "em_ajustes"].includes(item.status)) {
    throw new Error(`Status atual "${item.status}" não permite liberar para homologação.`);
  }

  const ramo = item.ramoHml ?? `hml/bac-${String(num).padStart(3, "0")}`;
  const ciclo = item.cicloHml + 1;
  const r = await prisma.backlogItem.updateMany({
    where: { id: item.id, status: item.status },
    data: { status: "em_homologacao", ramoHml: ramo, cicloHml: ciclo },
  });
  if (r.count === 0) throw new Error("O item mudou de status durante a operação.");
  await prisma.backlogEvento.create({
    data: {
      itemId: item.id,
      tipo: "liberado_homologacao",
      ciclo,
      detalhe: `Ramo ${ramo}`,
      autorNome: autor,
    },
  });
  console.log(`OK: BAC_${String(num).padStart(3, "0")} em homologação (ciclo ${ciclo}, ramo ${ramo}).`);
} catch (e) {
  console.error("Erro:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
