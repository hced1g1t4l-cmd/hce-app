"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SairButton } from "@/components/site/sair-button";
import { AvatarEditor } from "@/components/site/avatar-editor";
import { PerfilForm } from "@/components/site/perfil-form";
import { VerificarEmail } from "@/components/site/verificar-email";
import { capitalizarNome } from "@/lib/nome";
import { planoAtende } from "@/lib/planos";

type PerfilInit = React.ComponentProps<typeof PerfilForm>["init"];

type AssinaturaResumo = {
  plano: string;
  planoLabel: string;
  status: string;
  metodoLabel: string;
  valor: string;
  proximaCobranca: string;
};

type PagamentoItem = {
  data: string;
  valor: string;
  metodo: string;
  status: string;
};

type Props = {
  nome: string | null;
  email: string | null;
  plano: string;
  planoLabel: string;
  avatar: string | null;
  emailVerified: boolean;
  membroDesde: string | null;
  statusAssinatura: string;
  assinatura: AssinaturaResumo | null;
  pagamentos: PagamentoItem[];
  perfil: PerfilInit;
};

// Rótulo + cor do status da assinatura.
function statusAssinaturaInfo(s: string): { label: string; cls: string } {
  switch (s) {
    case "ativa":
      return { label: "Ativa", cls: "bg-emerald-100 text-emerald-700" };
    case "trial":
      return {
        label: "Aguardando pagamento",
        cls: "bg-brand-amber/25 text-brand-amber-dark",
      };
    case "inadimplente":
      return { label: "Pagamento em atraso", cls: "bg-red-100 text-red-700" };
    case "cancelada":
      return { label: "Cancelada", cls: "bg-surface-soft text-muted" };
    default:
      return { label: "Gratuito", cls: "bg-surface-soft text-muted" };
  }
}

type SecaoId = "visao" | "perfil" | "plano" | "pagamento" | "seguranca";

const NAV: { id: SecaoId; label: string; icon: React.ReactNode }[] = [
  {
    id: "visao",
    label: "Visão geral",
    icon: (
      <path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H4a1 1 0 0 1-1-1v-9.5Z" />
    ),
  },
  {
    id: "perfil",
    label: "Meu perfil",
    icon: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6" />
      </>
    ),
  },
  {
    id: "plano",
    label: "Meu plano",
    icon: (
      <>
        <path d="m12 3 2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9 6.7 19l1-5.8L3.5 9l5.9-.9L12 3Z" />
      </>
    ),
  },
  {
    id: "pagamento",
    label: "Pagamento",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18" />
      </>
    ),
  },
  {
    id: "seguranca",
    label: "Segurança",
    icon: (
      <>
        <rect x="5" y="10" width="14" height="10" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
  },
];

// Jornada de conteúdo: o que a pessoa acessa hoje e o que desbloqueia.
const CONTEUDOS: {
  titulo: string;
  desc: string;
  planoMin: string;
  href: string;
}[] = [
  {
    titulo: "Feed HCE",
    desc: "Artigos, referências e novidades para aprender e aplicar.",
    planoMin: "free",
    href: "/feed",
  },
  {
    titulo: "Soluções semanais para a cozinha",
    desc: "Atualizações práticas, toda semana.",
    planoMin: "essencial",
    href: "/mais-hce",
  },
  {
    titulo: "Receitas e fichas técnicas",
    desc: "Biblioteca com download em PDF.",
    planoMin: "profissional",
    href: "/mais-hce",
  },
];

function Icone({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function ContaDashboard(props: Props) {
  const {
    nome,
    email,
    plano,
    planoLabel,
    avatar,
    emailVerified,
    membroDesde,
    statusAssinatura,
    assinatura,
    pagamentos,
    perfil,
  } = props;
  const [secao, setSecao] = useState<SecaoId>("visao");
  const [cancelando, setCancelando] = useState(false);
  const [cancelErro, setCancelErro] = useState<string | null>(null);
  const nomeCap = capitalizarNome(nome) || "—";
  const primeiro = nomeCap.split(" ")[0];
  const statusInfo = statusAssinaturaInfo(statusAssinatura);
  const temAssinaturaAtiva =
    !!assinatura && assinatura.status !== "cancelada";
  const local = [perfil.cidade, perfil.estado].filter(Boolean).join(" / ");
  const redes = [
    perfil.linkedin && "LinkedIn",
    perfil.instagram && "Instagram",
    perfil.facebook && "Facebook",
  ].filter((r): r is string => Boolean(r));

  // Troca de seção a partir dos atalhos da Visão geral; volta ao topo do painel.
  function irPara(id: SecaoId) {
    setSecao(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function cancelarAssinatura() {
    if (
      !window.confirm(
        "Cancelar sua assinatura? O acesso volta ao plano Gratuito agora.",
      )
    ) {
      return;
    }
    setCancelando(true);
    setCancelErro(null);
    try {
      const res = await fetch("/api/pagamento/cancelar", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCancelErro(data?.error ?? "Não foi possível cancelar.");
        return;
      }
      window.location.reload();
    } catch {
      setCancelErro("Falha de conexão. Tente novamente.");
    } finally {
      setCancelando(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[264px_1fr] lg:gap-8">
      {/* ---------------- Menu lateral ---------------- */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-3xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center gap-4 lg:flex-col lg:items-center lg:text-center">
            <AvatarEditor initialImage={avatar} nome={nome} size={72} />
            <div className="min-w-0">
              <p className="truncate font-display font-bold text-brand-blue">
                {nomeCap}
              </p>
              <p className="truncate text-xs text-muted">{email}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 lg:justify-center">
                <span className="inline-block rounded-full bg-brand-amber/25 px-3 py-0.5 text-xs font-semibold text-brand-amber-dark">
                  Plano {planoLabel}
                </span>
                {emailVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-3 w-3"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4.5 4.5L19 7" />
                    </svg>
                    Verificado
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <nav
          aria-label="Seções da conta"
          className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:pb-0 hce-scroll-x"
        >
          {NAV.map((item) => {
            const ativo = secao === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSecao(item.id)}
                aria-current={ativo ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-left font-display text-sm font-semibold whitespace-nowrap transition-colors lg:rounded-2xl ${
                  ativo
                    ? "bg-brand-blue text-white shadow-sm"
                    : "bg-white text-brand-blue hover:bg-surface-soft"
                }`}
              >
                <Icone>{item.icon}</Icone>
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 hidden lg:block">
          <SairButton />
        </div>
      </aside>

      {/* ---------------- Conteúdo ---------------- */}
      <section className="min-w-0">
        {secao === "visao" && (
          <Painel titulo={`Olá, ${primeiro}!`} subtitulo="Esta é a sua área na HCE. Tudo da sua conta, em cinco blocos.">
            <div className="grid gap-5 lg:grid-cols-2">
              {/* 1 · Dados cadastrais */}
              <Bloco
                className="lg:col-span-2"
                titulo="Dados cadastrais"
                icone={NAV[1].icon}
                acao={{ label: "Editar dados", onClick: () => irPara("perfil") }}
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Dado rotulo="Nome" valor={nomeCap} />
                  <Dado rotulo="E-mail" valor={email ?? "—"} quebrar />
                  <Dado rotulo="Telefone" valor={perfil.telefone || "—"} />
                  <Dado rotulo="Cidade" valor={local || "—"} />
                  <Dado rotulo="Membro desde" valor={membroDesde ?? "—"} />
                </div>
              </Bloco>

              {/* 2 · Conteúdo disponível e feed */}
              <Bloco
                className="lg:col-span-2"
                titulo="Conteúdo disponível e feed"
                desc="Onde você está na jornada e o que dá para desbloquear."
                icone={
                  <>
                    <path d="M4 5h13v14H5a2 2 0 0 1-2-2V6" />
                    <path d="M17 8h3v9a2 2 0 0 1-2 2" />
                    <path d="M7 9h6M7 13h6M7 17h4" />
                  </>
                }
              >
                <ul className="grid gap-3">
                  {CONTEUDOS.map((c) => {
                    const liberado = planoAtende(plano, c.planoMin);
                    return (
                      <li
                        key={c.titulo}
                        className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-line bg-white p-4 sm:flex-nowrap"
                      >
                        <span
                          aria-hidden
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            liberado
                              ? "bg-brand-amber/25 text-brand-amber-dark"
                              : "bg-surface-soft text-muted"
                          }`}
                        >
                          {liberado ? <Check /> : <Cadeado />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-display font-semibold text-brand-blue">
                            {c.titulo}
                          </p>
                          <p className="text-sm text-muted">{c.desc}</p>
                        </div>
                        {liberado ? (
                          <Button
                            href={c.href}
                            size="md"
                            className="w-full shrink-0 sm:w-auto"
                          >
                            Abrir
                          </Button>
                        ) : (
                          <Button
                            href="/mais-hce"
                            size="md"
                            variant="ghost"
                            className="w-full shrink-0 border border-brand-blue/25 whitespace-nowrap sm:w-auto"
                          >
                            Com o +HCE
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Bloco>

              {/* 3 · Perfil, bio e @ */}
              <Bloco
                titulo="Perfil, bio e @"
                icone={NAV[1].icon}
                acao={{ label: "Editar perfil", onClick: () => irPara("perfil") }}
              >
                <div className="grid gap-4">
                  <Dado
                    rotulo="Seu @"
                    valor={perfil.handle ? `@${perfil.handle}` : "Ainda não definido"}
                  />
                  <div>
                    <p className="text-xs tracking-wide text-muted uppercase">Bio</p>
                    <p
                      className={`mt-1 line-clamp-3 leading-relaxed ${
                        perfil.bio ? "text-ink" : "text-muted"
                      }`}
                    >
                      {perfil.bio || "Conte um pouco sobre você e sua trajetória na gastronomia."}
                    </p>
                  </div>
                  {redes.length > 0 && (
                    <ul className="flex flex-wrap gap-2" aria-label="Redes informadas">
                      {redes.map((r) => (
                        <li
                          key={r}
                          className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-blue ring-1 ring-line"
                        >
                          {r}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Bloco>

              {/* 4 · Plano atual e pagamento */}
              <Bloco
                titulo="Plano atual e pagamento"
                icone={NAV[3].icon}
                acao={{
                  label: temAssinaturaAtiva ? "Ver pagamento" : "Ver meu plano",
                  onClick: () => irPara(temAssinaturaAtiva ? "pagamento" : "plano"),
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-display text-xl font-semibold text-brand-blue">
                    {planoLabel}
                  </p>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${statusInfo.cls}`}
                  >
                    {statusInfo.label}
                  </span>
                </div>
                {temAssinaturaAtiva && assinatura ? (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Dado rotulo="Valor" valor={`${assinatura.valor}/mês`} />
                    <Dado rotulo="Próxima cobrança" valor={assinatura.proximaCobranca} />
                  </div>
                ) : (
                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    Sem cobrança no momento. Conheça os planos do +HCE quando quiser
                    evoluir.
                  </p>
                )}
              </Bloco>

              {/* 5 · Segurança e troca de senha */}
              <Bloco
                className="lg:col-span-2"
                titulo="Segurança e troca de senha"
                icone={NAV[4].icon}
                acao={{ label: "Gerenciar", onClick: () => irPara("seguranca") }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs tracking-wide text-muted uppercase">
                      E-mail de acesso
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 font-medium text-ink">
                      <span className="break-all">{email ?? "—"}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          emailVerified
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-brand-amber/25 text-brand-amber-dark"
                        }`}
                      >
                        {emailVerified ? "Verificado" : "Pendente"}
                      </span>
                    </p>
                  </div>
                  <Dado rotulo="Senha" valor="Troca por link seguro enviado ao seu e-mail" />
                </div>
              </Bloco>
            </div>
          </Painel>
        )}

        {secao === "perfil" && (
          <Painel
            titulo="Meu perfil"
            subtitulo="Sua foto fica no menu ao lado. Complete os dados abaixo — ficam visíveis só para a HCE."
          >
            <PerfilForm init={perfil} embutido />
          </Painel>
        )}

        {secao === "plano" && (
          <Painel titulo="Meu plano" subtitulo="Acompanhe seu acesso e evolua quando quiser.">
            <div className="rounded-2xl border border-line bg-surface-soft p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs tracking-wide text-muted uppercase">
                    Plano atual
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-brand-blue">
                    {planoLabel}
                  </p>
                </div>
                <span
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${statusInfo.cls}`}
                >
                  {statusInfo.label}
                </span>
              </div>

              <ul className="mt-5 grid gap-2.5">
                {(plano === "free"
                  ? [
                      "Acesso ao Feed HCE",
                      "Conteúdos e novidades abertos",
                      "Sem qualquer cobrança",
                    ]
                  : [
                      "Acesso ao Feed HCE",
                      "Conteúdos exclusivos do seu plano",
                      "Materiais e e-books liberados",
                    ]
                ).map((item) => (
                  <li key={item} className="flex items-start gap-2 text-ink">
                    <Check /> <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {plano === "free" && (
              <div className="mt-6 rounded-2xl border border-brand-blue/15 bg-brand-blue p-6 text-white">
                <p className="font-display text-lg font-bold text-brand-amber">
                  Quer ir além?
                </p>
                <p className="mt-2 leading-relaxed text-white/90">
                  O +HCE reúne receitas, fichas técnicas, e-books e conteúdos para
                  fortalecer sua prática na cozinha e na gestão. Conheça os planos.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Button href="/mais-hce" size="md">
                    Ver planos do +HCE
                  </Button>
                </div>
              </div>
            )}
          </Painel>
        )}

        {secao === "pagamento" && (
          <Painel titulo="Pagamento" subtitulo="Sua assinatura, faturas e recibos.">
            {temAssinaturaAtiva && assinatura ? (
              <div className="rounded-2xl border border-line bg-surface-soft p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs tracking-wide text-muted uppercase">
                      Assinatura
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-brand-blue">
                      {assinatura.planoLabel}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold ${statusInfo.cls}`}
                  >
                    {statusInfo.label}
                  </span>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-3">
                  <Dado rotulo="Valor" valor={`${assinatura.valor}/mês`} />
                  <Dado rotulo="Método" valor={assinatura.metodoLabel} />
                  <Dado
                    rotulo="Próxima cobrança"
                    valor={assinatura.proximaCobranca}
                  />
                </div>

                {assinatura.status === "inadimplente" && (
                  <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    Há uma cobrança em atraso. Regularize o pagamento para manter
                    o acesso.
                  </p>
                )}

                {cancelErro && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                  >
                    {cancelErro}
                  </p>
                )}

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={cancelarAssinatura}
                    disabled={cancelando}
                    className="rounded-full border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {cancelando ? "Cancelando…" : "Cancelar assinatura"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-brand-blue/15 bg-brand-blue p-6 text-white">
                <p className="font-display text-lg font-bold text-brand-amber">
                  {assinatura?.status === "cancelada"
                    ? "Sua assinatura está cancelada"
                    : "Você está no plano Gratuito"}
                </p>
                <p className="mt-2 leading-relaxed text-white/90">
                  Assine o +HCE para desbloquear receitas, fichas técnicas,
                  e-books e conteúdos exclusivos.
                </p>
                <div className="mt-4">
                  <Button href="/mais-hce" size="md">
                    Ver planos do +HCE
                  </Button>
                </div>
              </div>
            )}

            {pagamentos.length > 0 && (
              <div className="mt-8 border-t border-line pt-6">
                <h3 className="font-display text-sm font-bold tracking-wide text-brand-blue uppercase">
                  Histórico de cobranças
                </h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted">
                        <th className="pb-2 font-medium">Data</th>
                        <th className="pb-2 font-medium">Valor</th>
                        <th className="pb-2 font-medium">Método</th>
                        <th className="pb-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagamentos.map((p, i) => (
                        <tr key={i} className="border-t border-line">
                          <td className="py-2.5 text-ink">{p.data}</td>
                          <td className="py-2.5 text-ink">{p.valor}</td>
                          <td className="py-2.5 text-ink">{p.metodo}</td>
                          <td className="py-2.5 text-ink">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Painel>
        )}

        {secao === "seguranca" && (
          <Painel titulo="Segurança" subtitulo="Cuide do acesso à sua conta.">
            <div className="grid gap-4">
              <Dado rotulo="E-mail de acesso" valor={email ?? "—"} quebrar />
              <VerificarEmail email={email} emailVerified={emailVerified} />
              <div className="rounded-2xl border border-line bg-surface-soft p-5">
                <p className="font-display font-semibold text-brand-blue">
                  Senha
                </p>
                <p className="mt-1 text-sm text-muted">
                  Para trocar sua senha, enviamos um link seguro para o seu e-mail.
                </p>
                <div className="mt-4">
                  <Button
                    href="/esqueci-senha"
                    size="md"
                    variant="ghost"
                    className="border border-brand-blue/25"
                  >
                    Alterar minha senha
                  </Button>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-line pt-6 lg:hidden">
              <SairButton />
            </div>
          </Painel>
        )}

        {/* Sair sempre acessível no mobile */}
        <div className="mt-6 lg:hidden">
          {secao !== "seguranca" && <SairButton />}
        </div>
      </section>
    </div>
  );
}

function Painel({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8">
      <h1 className="font-display text-2xl font-bold text-brand-blue sm:text-3xl">
        {titulo}
      </h1>
      {subtitulo && (
        <p className="mt-1.5 leading-relaxed text-muted">{subtitulo}</p>
      )}
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Bloco({
  titulo,
  desc,
  icone,
  acao,
  className = "",
  children,
}: {
  titulo: string;
  desc?: string;
  icone: React.ReactNode;
  acao?: { label: string; onClick: () => void };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-2xl border border-line bg-surface-soft p-5 sm:p-6 ${className}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-blue ring-1 ring-line"
          >
            <Icone>{icone}</Icone>
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-brand-blue">
              {titulo}
            </h2>
            {desc && <p className="text-sm text-muted">{desc}</p>}
          </div>
        </div>
        {acao && (
          <button
            type="button"
            onClick={acao.onClick}
            className="shrink-0 rounded-full px-3 py-1.5 font-display text-sm font-semibold text-brand-amber-dark underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-amber"
          >
            {acao.label} →
          </button>
        )}
      </header>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Dado({
  rotulo,
  valor,
  quebrar,
}: {
  rotulo: string;
  valor: string;
  quebrar?: boolean;
}) {
  return (
    <div>
      <p className="text-xs tracking-wide text-muted uppercase">{rotulo}</p>
      <p className={`mt-1 font-medium text-ink ${quebrar ? "break-all" : ""}`}>
        {valor}
      </p>
    </div>
  );
}

function Cadeado() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function Check() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-0.5 h-4 w-4 shrink-0 text-brand-amber-dark"
      aria-hidden="true"
    >
      <path d="m5 12 4.5 4.5L19 7" />
    </svg>
  );
}
