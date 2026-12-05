import Link from "next/link";
import { requireAdmin } from "@/lib/adm";
import { prisma } from "@/lib/db";
import {
  codigoBacklog,
  statusInfo,
  STATUS_HOMOLOGACAO,
  urlHomologacao,
} from "@/lib/backlog";
import {
  configGithub,
  diagnosticoGithub,
  previewDoRamo,
  type Preview,
} from "@/lib/github-hml";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata = { robots: { index: false, follow: false } };

const ESTADO: Record<string, { texto: string; cls: string }> = {
  pronto: { texto: "Pronto para testar", cls: "bg-emerald-100 text-emerald-800" },
  pendente: { texto: "Compilando na Vercel…", cls: "bg-amber-100 text-amber-800" },
  falhou: { texto: "Falha no build", cls: "bg-red-100 text-red-800" },
  sem_deploy: { texto: "Aguardando a Vercel criar o ambiente", cls: "bg-slate-100 text-slate-700" },
  indisponivel: { texto: "Estado indisponível", cls: "bg-slate-100 text-slate-700" },
};

// Ambiente de homologacao: uma copia completa do site (preview da Vercel) por
// item do backlog. Esta pagina lista os itens em homologacao e leva ate la.
export default async function AdmHomologacaoPage() {
  await requireAdmin();
  const gh = configGithub();
  const diag = await diagnosticoGithub();

  const todos = await prisma.backlogItem.findMany({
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
  const itens = todos
    .map((r, i) => ({ ...r, codigo: codigoBacklog(i + 1) }))
    .filter((r) => (STATUS_HOMOLOGACAO as string[]).includes(r.status));

  const previews = new Map<string, Preview>();
  await Promise.all(
    itens
      .filter((r) => r.ramoHml && (r.status === "em_homologacao" || r.status === "em_ajustes"))
      .map(async (r) => previews.set(r.id, await previewDoRamo(r.ramoHml as string))),
  );

  return (
    <main className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-2xl font-bold text-brand-blue">
          Homologação
        </h1>
        <p className="mt-1 text-sm text-muted">
          Cada item em homologação tem uma cópia completa do site, com endereço
          próprio. Teste lá e, no backlog, marque <b>Homologado</b> (publica em
          produção) ou <b>Não homologado</b> (registra os motivos).
        </p>

        {!gh.ok && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            O <code>GITHUB_TOKEN</code> ainda não está configurado na Vercel. Sem
            ele não dá para mostrar o endereço dos ambientes nem publicar ao
            aceitar. Veja o passo a passo com o time técnico.
          </p>
        )}

        <details className="mt-4 rounded-xl border border-line bg-white px-4 py-3 text-sm" open={!gh.ok || diag.respostaRepo !== 200}>
          <summary className="cursor-pointer font-semibold text-brand-blue">
            Diagnóstico da configuração
          </summary>
          <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-[auto_1fr]">
            <dt className="text-muted">Ambiente deste deploy</dt>
            <dd className="font-mono">{diag.ambiente}</dd>
            <dt className="text-muted">Commit deste deploy</dt>
            <dd className="font-mono">{diag.commit ?? "—"}</dd>
            <dt className="text-muted">GITHUB_TOKEN presente</dt>
            <dd className="font-mono">
              {diag.tokenPresente
                ? `sim (${diag.tamanhoToken} caracteres${diag.prefixoValido ? "" : ", formato inesperado"})`
                : "não"}
            </dd>
            <dt className="text-muted">Variáveis com “GITHUB” no nome</dt>
            <dd className="font-mono">{diag.nomesGithub.length ? diag.nomesGithub.join(", ") : "nenhuma"}</dd>
            <dt className="text-muted">Repositório / branch base</dt>
            <dd className="font-mono">{diag.repo} → {diag.base}</dd>
            <dt className="text-muted">Resposta do GitHub</dt>
            <dd className="font-mono">
              {diag.respostaRepo === null
                ? "não testado"
                : diag.respostaRepo === 200
                  ? "200 (token válido)"
                  : diag.respostaRepo === 401
                    ? "401 (token inválido ou expirado)"
                    : diag.respostaRepo === 404
                      ? "404 (token sem acesso ao repositório)"
                      : String(diag.respostaRepo)}
            </dd>
          </dl>
        </details>

        <div className="mt-6 space-y-3">
          {itens.length === 0 && (
            <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-muted">
              Nenhum item em homologação agora.
            </p>
          )}
          {itens.map((it) => {
            const p = previews.get(it.id);
            const link = urlHomologacao(p?.url ?? null, it.caminhoHml);
            const e = p ? ESTADO[p.estado] : null;
            const s = statusInfo(it.status);
            return (
              <div key={it.id} className="rounded-2xl border border-line bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-muted">{it.codigo}</span>
                  <span className={"rounded-full px-2.5 py-0.5 text-xs font-semibold " + s.badge}>
                    {s.label}
                  </span>
                  {it.cicloHml > 0 && (
                    <span className="text-xs text-muted">ciclo {it.cicloHml}</span>
                  )}
                  {e && (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.cls}`}>
                      {e.texto}
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 font-display text-base font-bold text-ink">{it.titulo}</h2>
                {it.ramoHml && (
                  <p className="mt-0.5 text-xs text-muted">
                    Ramo <code>{it.ramoHml}</code>
                    {it.caminhoHml && (
                      <>
                        {" "}· abre em <code>{it.caminhoHml}</code>
                      </>
                    )}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {link && (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700"
                    >
                      Abrir homologação ↗
                    </a>
                  )}
                  <Link
                    href="/adm/backlog"
                    className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-brand-blue ring-1 ring-line transition-colors hover:bg-surface-soft"
                  >
                    Ir ao backlog
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
