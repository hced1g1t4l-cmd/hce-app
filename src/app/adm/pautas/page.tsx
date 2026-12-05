import { requireAdmin } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { PautasPainel, type PautaRow } from "@/components/adm/pautas-painel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata = { robots: { index: false, follow: false } };

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

// Radar de pautas (BAC_146): termos de busca que orientam a linha editorial do
// Feed, com atalho para o Google Trends e a leitura dos artigos que viraram.
export default async function AdmPautasPage() {
  await requireAdmin();

  const [termos, artigos] = await Promise.all([
    prisma.pautaTermo.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.artigo.findMany({
      where: { publicado: true },
      orderBy: { publicadoEm: "desc" },
      select: { id: true, titulo: true, publicadoEm: true },
    }),
  ]);

  // Leitura dos artigos ligados a pautas (métricas que o Feed já registra).
  const ligados = termos.map((t) => t.artigoId).filter((x): x is string => !!x);
  const metricas = ligados.length
    ? await prisma.feedAcesso.groupBy({
        by: ["artigoId"],
        where: { artigoId: { in: ligados } },
        _count: { _all: true },
        _avg: { durationMs: true },
      })
    : [];
  const porArtigo = new Map(
    metricas.map((m) => [
      m.artigoId as string,
      { leituras: m._count._all, mediaSeg: m._avg.durationMs ? Math.round(m._avg.durationMs / 1000) : null },
    ]),
  );
  const tituloArtigo = new Map(artigos.map((a) => [a.id, a.titulo]));

  const linhas: PautaRow[] = termos.map((t) => ({
    id: t.id,
    termo: t.termo,
    tema: t.tema,
    status: t.status,
    notas: t.notas ?? "",
    artigoId: t.artigoId,
    artigoTitulo: t.artigoId ? (tituloArtigo.get(t.artigoId) ?? "Artigo não publicado") : null,
    leituras: t.artigoId ? (porArtigo.get(t.artigoId)?.leituras ?? 0) : null,
    mediaSeg: t.artigoId ? (porArtigo.get(t.artigoId)?.mediaSeg ?? null) : null,
    criadoPorNome: t.criadoPorNome,
    criadoTs: t.createdAt.getTime(),
  }));

  return (
    <main className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-2xl font-bold text-brand-blue">
          Radar de pautas
        </h1>
        <p className="mt-1 text-sm text-muted">
          Termos que o público profissional procura no Google, para orientar a
          linha editorial do Feed. Compare a tendência no Google Trends e, quando
          a pauta virar artigo, ligue o artigo para acompanhar a leitura.
        </p>
        <PautasPainel
          itens={linhas}
          artigos={artigos.map((a) => ({
            id: a.id,
            titulo: a.titulo,
            data: a.publicadoEm ? fmtData.format(a.publicadoEm) : "",
          }))}
        />
      </div>
    </main>
  );
}
