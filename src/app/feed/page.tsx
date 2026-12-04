import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Container } from "@/components/site/container";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { FeedTracker } from "@/components/site/feed-tracker";
import { TexturaAzul } from "@/components/site/textura-azul";
import { prisma } from "@/lib/db";
import { COLUNAS, colunaDoAutor, dataLonga } from "@/lib/feed";
import { getSessionUser } from "@/lib/auth-user";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Feed HCE · Colunas",
  description:
    "O Feed HCE reúne as colunas da chef Cris Leite, do chef Gio Gropello e de convidados, com artigos e conteúdos sobre gastronomia, alimentação, hospitalidade e gestão.",
  alternates: { canonical: "/feed" },
  openGraph: {
    title: "Feed HCE · Colunas",
    description:
      "Colunas da chef Cris Leite, do chef Gio Gropello e de convidados sobre gastronomia, alimentação e hospitalidade.",
    url: "/feed",
  },
};

export default async function FeedPage() {
  // Frente A: o Feed (mesmo gratuito) exige conta. Visitante sem sessao vai
  // para o cadastro grátis e volta para o Feed depois de entrar.
  const sessao = await getSessionUser();
  if (!sessao) redirect("/criar-conta?redirect=/feed");
  // E-mail obrigatoriamente confirmado.
  if (!sessao.emailVerificado) redirect("/verificar-email?apos=/feed");

  // Métrica de acesso ao índice do Feed (BAC_109). artigoId null = índice.
  const acesso = await prisma.feedAcesso.create({
    data: { userId: sessao.id, artigoId: null },
    select: { id: true },
  });

  // BAC_168: o Feed tem três ambientes (colunas). Aqui só o resumo de cada um;
  // as publicações ficam em /feed/colunas/[coluna].
  const artigos = await prisma.artigo.findMany({
    where: { publicado: true },
    orderBy: [{ publicadoEm: "desc" }, { updatedAt: "desc" }],
    select: {
      titulo: true,
      capaUrl: true,
      autor: true,
      publicadoEm: true,
      updatedAt: true,
    },
  });

  const resumo = COLUNAS.map((coluna) => {
    const doAutor = artigos.filter((a) => colunaDoAutor(a.autor) === coluna.slug);
    const ultimo = doAutor[0] ?? null; // lista já vem do mais recente
    return {
      coluna,
      total: doAutor.length,
      ultimoTitulo: ultimo?.titulo ?? null,
      ultimaData: ultimo ? (ultimo.publicadoEm ?? ultimo.updatedAt) : null,
      capaUrl: doAutor.find((a) => a.capaUrl)?.capaUrl ?? null,
    };
  });

  return (
    <>
      <SiteHeader />
      <FeedTracker viewId={acesso.id} />

      <main id="conteudo" className="flex-1">
        {/* INTRO */}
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
            <span className="font-display text-sm font-semibold tracking-[0.28em] text-brand-amber uppercase">
              Feed HCE
            </span>
            <h1 className="mx-auto mt-3 max-w-3xl font-display text-3xl font-bold text-balance text-white sm:text-5xl">
              Conteúdo que forma e transforma
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-white/80">
              Artigos, dicas e reflexões sobre gastronomia, hospitalidade e
              gestão de Alimentos &amp; Bebidas, direto de quem vive o setor.
            </p>
          </Container>
        </section>

        {/* COLUNAS */}
        <section className="bg-surface-soft py-10 sm:py-14">
          <Container>
            <div className="grid gap-8 md:grid-cols-3">
              {resumo.map(
                ({ coluna, total, ultimoTitulo, ultimaData, capaUrl }) => (
                  <article
                    key={coluna.slug}
                    className="reveal group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-xl motion-reduce:transform-none motion-reduce:transition-none"
                  >
                    <Link
                      href={`/feed/colunas/${coluna.slug}`}
                      className="flex flex-1 flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-amber"
                    >
                      <div className="relative aspect-video bg-gradient-to-br from-brand-blue to-brand-blue-deep">
                        {capaUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={capaUrl}
                            alt=""
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-6">
                        <span className="font-display text-xs font-semibold tracking-widest text-brand-amber-dark uppercase">
                          {total === 0
                            ? "Em breve"
                            : total === 1
                              ? "1 publicação"
                              : `${total} publicações`}
                        </span>
                        <h2 className="mt-2 font-display text-xl font-bold text-brand-blue">
                          {coluna.nome}
                        </h2>
                        <p className="mt-3 flex-1 leading-relaxed text-muted">
                          {coluna.descricao}
                        </p>
                        {ultimoTitulo && ultimaData ? (
                          <p className="mt-5 text-xs tracking-wide text-muted uppercase">
                            Mais recente: {ultimoTitulo} ·{" "}
                            {dataLonga(ultimaData)}
                          </p>
                        ) : (
                          <p className="mt-5 text-xs tracking-wide text-muted uppercase">
                            {coluna.vazio}
                          </p>
                        )}
                        <span className="mt-5 font-display text-sm font-semibold text-brand-blue transition-colors group-hover:text-brand-amber-dark">
                          Ver coluna →
                        </span>
                      </div>
                    </Link>
                  </article>
                ),
              )}
            </div>
          </Container>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
