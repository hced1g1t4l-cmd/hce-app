import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/site/container";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { ArtigoCard, type FeedItem } from "@/components/site/feed-artigo-card";
import { FeedCarrossel } from "@/components/site/feed-carrossel";
import { FeedTracker } from "@/components/site/feed-tracker";
import { TexturaAzul } from "@/components/site/textura-azul";
import { prisma } from "@/lib/db";
import { colunaDoAutor, colunaPorSlug, dataLonga } from "@/lib/feed";
import { getSessionUser } from "@/lib/auth-user";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ coluna: string }>;
}): Promise<Metadata> {
  const { coluna: slug } = await params;
  const coluna = colunaPorSlug(slug);
  if (!coluna) return { title: "Coluna não encontrada · Feed HCE" };
  return {
    title: `${coluna.nome} · Feed HCE`,
    description: coluna.descricao,
    alternates: { canonical: `/feed/colunas/${coluna.slug}` },
    openGraph: {
      title: `${coluna.nome} · Feed HCE`,
      description: coluna.descricao,
      url: `/feed/colunas/${coluna.slug}`,
    },
  };
}

// BAC_168: ambiente de uma coluna do Feed. Lista só as publicações cujo autor
// ("Redigido por") pertence a esta coluna (ver colunaDoAutor em lib/feed.ts).
export default async function ColunaPage({
  params,
}: {
  params: Promise<{ coluna: string }>;
}) {
  const { coluna: slug } = await params;
  const coluna = colunaPorSlug(slug);
  if (!coluna) notFound();

  const caminho = `/feed/colunas/${coluna.slug}`;
  const sessao = await getSessionUser();
  if (!sessao) redirect(`/criar-conta?redirect=${caminho}`);
  if (!sessao.emailVerificado) redirect(`/verificar-email?apos=${caminho}`);

  // Métrica de acesso (BAC_109): conta como acesso a uma listagem do Feed
  // (artigoId null), igual ao índice.
  const acesso = await prisma.feedAcesso.create({
    data: { userId: sessao.id, artigoId: null },
    select: { id: true },
  });

  const artigos = await prisma.artigo.findMany({
    where: { publicado: true },
    orderBy: [{ publicadoEm: "desc" }, { updatedAt: "desc" }],
    select: {
      id: true,
      slug: true,
      titulo: true,
      resumo: true,
      capaUrl: true,
      autor: true,
      publicadoEm: true,
      updatedAt: true,
    },
  });

  const itens: FeedItem[] = artigos
    .filter((a) => colunaDoAutor(a.autor) === coluna.slug)
    .map((a) => ({
      id: a.id,
      slug: a.slug,
      titulo: a.titulo,
      resumo: a.resumo,
      capaUrl: a.capaUrl,
      meta: `${a.autor} · ${dataLonga(a.publicadoEm ?? a.updatedAt)}`,
    }));

  return (
    <>
      <SiteHeader />
      <FeedTracker viewId={acesso.id} />

      <main id="conteudo" className="flex-1">
        {/* INTRO DA COLUNA */}
        <section className="relative overflow-hidden bg-gradient-to-b from-brand-blue to-brand-blue-deep py-10 text-white sm:py-14">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-brand-amber/15 blur-3xl"
          />
          <TexturaAzul
            src="/brand/texturas/textura-cozinha-5.jpg"
            opacidade={0.16}
            veu={0}
          />
          <Container className="relative text-center">
            <Link
              href="/feed"
              className="text-sm font-semibold text-brand-amber transition-colors hover:text-brand-amber-dark"
            >
              ← Feed HCE
            </Link>
            <h1 className="mx-auto mt-4 max-w-3xl font-display text-3xl font-bold text-balance text-white sm:text-5xl">
              {coluna.nome}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-white/80">
              {coluna.descricao}
            </p>
          </Container>
        </section>

        {/* PUBLICAÇÕES */}
        <section className="bg-surface-soft py-10 sm:py-14">
          <Container>
            {itens.length === 0 ? (
              <div className="mx-auto max-w-xl rounded-3xl border border-line bg-white p-12 text-center">
                <h2 className="font-display text-2xl font-bold text-brand-blue">
                  Em breve
                </h2>
                <p className="mt-3 leading-relaxed text-muted">
                  {coluna.vazio}
                </p>
                <Link
                  href="/feed"
                  className="mt-6 inline-block font-display text-sm font-semibold text-brand-blue transition-colors hover:text-brand-amber-dark"
                >
                  Ver as outras colunas
                </Link>
              </div>
            ) : (
              <>
                {/* Mobile: carrossel (último artigo já em foto + texto) */}
                <FeedCarrossel items={itens} className="md:hidden" />

                {/* Desktop/tablet: grade */}
                <div className="hidden gap-8 md:grid md:grid-cols-2 lg:grid-cols-3">
                  {itens.map((it) => (
                    <ArtigoCard key={it.id} item={it} className="reveal" />
                  ))}
                </div>
              </>
            )}
          </Container>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
