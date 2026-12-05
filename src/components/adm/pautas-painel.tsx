"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  MAX_COMPARAR,
  STATUS_PAUTA,
  TEMAS,
  statusPautaInfo,
  temaInfo,
  urlTrends,
  type PautaTema,
} from "@/lib/pautas";

export type PautaRow = {
  id: string;
  termo: string;
  tema: string;
  status: string;
  notas: string;
  artigoId: string | null;
  artigoTitulo: string | null;
  leituras: number | null;
  mediaSeg: number | null;
  criadoPorNome: string;
  criadoTs: number;
};

type ArtigoOpcao = { id: string; titulo: string; data: string };

// Ordem na lista: o que está em andamento editorial primeiro.
const ORDEM: Record<string, number> = {
  pauta: 0,
  producao: 1,
  ideia: 2,
  publicado: 3,
  descartado: 4,
};

async function enviar(url: string, method: string, body?: unknown) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: res.ok, error: d.error };
  } catch {
    return { ok: false, error: "Falha de conexão. Tente novamente." };
  }
}

export function PautasPainel({
  itens,
  artigos,
}: {
  itens: PautaRow[];
  artigos: ArtigoOpcao[];
}) {
  const router = useRouter();
  const [termo, setTermo] = useState("");
  const [tema, setTema] = useState<PautaTema>("custos");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [filtroStatus, setFiltroStatus] = useState("ativos");
  const [filtroTema, setFiltroTema] = useState("");
  const [comparar, setComparar] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [notaAberta, setNotaAberta] = useState<string | null>(null);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    const r = await enviar("/api/adm/pautas", "POST", { termo, tema });
    setSalvando(false);
    if (!r.ok) return setErro(r.error ?? "Não foi possível salvar.");
    setTermo("");
    router.refresh();
  }

  async function sugestoes() {
    setSalvando(true);
    setErro(null);
    const r = await enviar("/api/adm/pautas", "POST", { sugestoes: true });
    setSalvando(false);
    if (!r.ok) return setErro(r.error ?? "Não foi possível adicionar.");
    router.refresh();
  }

  async function atualizar(id: string, dados: Record<string, unknown>) {
    setOcupado(id);
    setErro(null);
    const r = await enviar(`/api/adm/pautas/${id}`, "PATCH", dados);
    setOcupado(null);
    if (!r.ok) {
      setErro(r.error ?? "Não foi possível atualizar.");
      return false;
    }
    router.refresh();
    return true;
  }

  async function excluir(it: PautaRow) {
    if (!confirm(`Excluir "${it.termo}" do radar?`)) return;
    setOcupado(it.id);
    const r = await enviar(`/api/adm/pautas/${it.id}`, "DELETE");
    setOcupado(null);
    if (!r.ok) return setErro(r.error ?? "Não foi possível excluir.");
    setComparar((c) => c.filter((x) => x !== it.id));
    router.refresh();
  }

  function alternarComparar(id: string) {
    setComparar((c) =>
      c.includes(id)
        ? c.filter((x) => x !== id)
        : c.length >= MAX_COMPARAR
          ? c
          : [...c, id],
    );
  }

  const filtrados = useMemo(
    () =>
      itens
        .filter((it) =>
          filtroStatus === "ativos"
            ? it.status !== "descartado" && it.status !== "publicado"
            : filtroStatus === "todos" || it.status === filtroStatus,
        )
        .filter((it) => !filtroTema || it.tema === filtroTema)
        .sort(
          (a, b) =>
            (ORDEM[a.status] ?? 9) - (ORDEM[b.status] ?? 9) ||
            a.criadoTs - b.criadoTs,
        ),
    [itens, filtroStatus, filtroTema],
  );

  const termosComparar = comparar
    .map((id) => itens.find((i) => i.id === id)?.termo)
    .filter((t): t is string => !!t);

  return (
    <div className="mt-6">
      {/* ROTINA EDITORIAL */}
      <details className="rounded-2xl border border-line bg-white p-5 shadow-sm">
        <summary className="cursor-pointer font-display text-sm font-semibold text-brand-blue">
          Rotina editorial (15 minutos por semana)
        </summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink">
          <li>Marque até 5 candidatos e clique em “Comparar no Google Trends”.</li>
          <li>
            Vira <b>pauta</b> o termo que cumpre os quatro critérios: a busca está
            subindo ou tem pico nas próximas 4 a 8 semanas; serve ao profissional
            de cozinha e gestão; a HCE tem autoridade no tema; rende um artigo
            prático.
          </li>
          <li>
            Busca de público caseiro entra só reescrita para o profissional. Ex.:
            “sobrecoxa assada” vira “Sobrecoxa assada no cardápio: rendimento,
            custo por porção e ficha técnica”.
          </li>
          <li>
            Publicou? Ligue o artigo ao termo para acompanhar as leituras aqui.
          </li>
        </ol>
      </details>

      {/* NOVO TERMO */}
      <form
        onSubmit={criar}
        className="mt-4 grid gap-3 rounded-2xl border border-line bg-white p-5 shadow-sm sm:grid-cols-[1fr_220px_auto] sm:items-end"
      >
        <label className="block">
          <span className="font-display text-sm font-semibold text-brand-blue">
            Termo de busca
          </span>
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            maxLength={80}
            placeholder="Ex.: ficha técnica de sobremesa"
            className="hce-input mt-1.5"
          />
        </label>
        <label className="block">
          <span className="font-display text-sm font-semibold text-brand-blue">Tema</span>
          <select
            value={tema}
            onChange={(e) => setTema(e.target.value as PautaTema)}
            className="hce-input mt-1.5"
          >
            {TEMAS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={salvando || termo.trim().length < 2}
          className="rounded-full bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-deep disabled:opacity-60"
        >
          {salvando ? "Salvando…" : "Adicionar ao radar"}
        </button>
      </form>

      {erro && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {erro}
        </p>
      )}

      {/* FILTROS */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hce-scroll-x -mx-1 flex gap-1.5 overflow-x-auto px-1">
          {[
            { valor: "ativos", label: "Em aberto" },
            ...STATUS_PAUTA.map((s) => ({ valor: s.valor, label: s.label })),
            { valor: "todos", label: "Todos" },
          ].map((f) => (
            <button
              key={f.valor}
              type="button"
              onClick={() => setFiltroStatus(f.valor)}
              className={
                "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors " +
                (filtroStatus === f.valor
                  ? "bg-brand-blue text-white"
                  : "bg-white text-muted ring-1 ring-line hover:bg-surface-soft")
              }
            >
              {f.label}
            </button>
          ))}
        </div>
        <select
          value={filtroTema}
          onChange={(e) => setFiltroTema(e.target.value)}
          className="hce-input sm:w-56"
          aria-label="Filtrar por tema"
        >
          <option value="">Todos os temas</option>
          {TEMAS.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {/* LISTA */}
      <div className="mt-4 space-y-3 pb-24">
        {itens.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center">
            <p className="text-muted">O radar ainda está vazio.</p>
            <button
              type="button"
              onClick={sugestoes}
              disabled={salvando}
              className="mt-3 rounded-full bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-deep disabled:opacity-60"
            >
              Adicionar a lista inicial sugerida (12 termos)
            </button>
          </div>
        )}
        {itens.length > 0 && filtrados.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-muted">
            Nenhum termo neste filtro.
          </p>
        )}

        {filtrados.map((it) => {
          const t = temaInfo(it.tema);
          const s = statusPautaInfo(it.status);
          const marcado = comparar.includes(it.id);
          const busy = ocupado === it.id;
          const limite = !marcado && comparar.length >= MAX_COMPARAR;
          return (
            <div key={it.id} className="rounded-2xl border border-line bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <input
                    type="checkbox"
                    checked={marcado}
                    disabled={limite}
                    onChange={() => alternarComparar(it.id)}
                    aria-label={`Comparar "${it.termo}" no Google Trends`}
                    title={limite ? `Máximo de ${MAX_COMPARAR} termos por comparação` : undefined}
                    className="mt-1 h-4 w-4 shrink-0 accent-brand-blue"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-base font-semibold text-ink">{it.termo}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${t.badge}`}>
                        {t.label}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.badge}`}>
                        {s.label}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={urlTrends([it.termo])}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full px-3 py-1.5 text-xs font-semibold text-brand-blue ring-1 ring-line transition-colors hover:bg-surface-soft"
                  >
                    Ver no Google Trends ↗
                  </a>
                  <select
                    value={it.status}
                    disabled={busy}
                    onChange={(e) => void atualizar(it.id, { status: e.target.value })}
                    aria-label={`Status de "${it.termo}"`}
                    className="hce-input w-auto py-1.5 text-xs"
                  >
                    {STATUS_PAUTA.map((st) => (
                      <option key={st.valor} value={st.valor}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setNotaAberta(notaAberta === it.id ? null : it.id)}
                    className="rounded-full px-3 py-1.5 text-xs font-semibold text-muted ring-1 ring-line transition-colors hover:bg-surface-soft"
                  >
                    {notaAberta === it.id ? "Fechar" : "Detalhes"}
                  </button>
                </div>
              </div>

              {it.notas && notaAberta !== it.id && (
                <p className="mt-2 line-clamp-2 pl-7 text-sm text-muted">{it.notas}</p>
              )}

              {it.artigoId && (
                <p className="mt-2 pl-7 text-sm text-ink">
                  Artigo: <b>{it.artigoTitulo}</b>{" "}
                  <span className="text-muted">
                    · {it.leituras ?? 0} leitura(s)
                    {it.mediaSeg !== null ? ` · ${it.mediaSeg}s em média` : ""}
                  </span>
                </p>
              )}

              {notaAberta === it.id && (
                <Detalhes
                  it={it}
                  artigos={artigos}
                  busy={busy}
                  onSalvar={(dados) => atualizar(it.id, dados)}
                  onExcluir={() => void excluir(it)}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* BARRA DE COMPARAÇÃO */}
      {comparar.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink">
              <b>{comparar.length}</b> de {MAX_COMPARAR} termo(s):{" "}
              <span className="text-muted">{termosComparar.join(" · ")}</span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setComparar([])}
                className="rounded-full px-4 py-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-soft"
              >
                Limpar
              </button>
              <a
                href={urlTrends(termosComparar)}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-brand-blue px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-deep"
              >
                Comparar no Google Trends ↗
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Detalhes({
  it,
  artigos,
  busy,
  onSalvar,
  onExcluir,
}: {
  it: PautaRow;
  artigos: ArtigoOpcao[];
  busy: boolean;
  onSalvar: (dados: Record<string, unknown>) => Promise<boolean>;
  onExcluir: () => void;
}) {
  const [termo, setTermo] = useState(it.termo);
  const [tema, setTema] = useState(it.tema);
  const [notas, setNotas] = useState(it.notas);
  const [artigoId, setArtigoId] = useState(it.artigoId ?? "");
  const mudou =
    termo.trim() !== it.termo ||
    tema !== it.tema ||
    notas.trim() !== it.notas.trim() ||
    artigoId !== (it.artigoId ?? "");

  return (
    <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:pl-7">
      <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
        <label className="block">
          <span className="text-xs font-semibold text-brand-blue">Termo</span>
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            maxLength={80}
            className="hce-input mt-1"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-brand-blue">Tema</span>
          <select value={tema} onChange={(e) => setTema(e.target.value)} className="hce-input mt-1">
            {TEMAS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="text-xs font-semibold text-brand-blue">
          Anotações <span className="font-normal text-muted">(tendência, ângulo, sazonalidade)</span>
        </span>
        <textarea
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder="Ex.: sobe em maio, antes do inverno. Ângulo: rendimento e custo por porção."
          className="hce-input mt-1 resize-y"
        />
      </label>
      <label className="block">
        <span className="text-xs font-semibold text-brand-blue">
          Artigo do Feed <span className="font-normal text-muted">(ao ligar, a pauta vira “Publicado”)</span>
        </span>
        <select value={artigoId} onChange={(e) => setArtigoId(e.target.value)} className="hce-input mt-1">
          <option value="">Nenhum</option>
          {artigos.map((a) => (
            <option key={a.id} value={a.id}>
              {a.titulo}
              {a.data ? ` (${a.data})` : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={busy || !mudou || termo.trim().length < 2}
            onClick={() =>
              void onSalvar({
                ...(termo.trim() !== it.termo ? { termo: termo.trim() } : {}),
                ...(tema !== it.tema ? { tema } : {}),
                ...(notas.trim() !== it.notas.trim() ? { notas } : {}),
                ...(artigoId !== (it.artigoId ?? "") ? { artigoId: artigoId || null } : {}),
              })
            }
            className="rounded-full bg-brand-blue px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-deep disabled:opacity-60"
          >
            {busy ? "Salvando…" : "Salvar"}
          </button>
          <span className="text-xs text-muted">Adicionado por {it.criadoPorNome}</span>
        </div>
        <button
          type="button"
          onClick={onExcluir}
          disabled={busy}
          className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-60"
        >
          Excluir do radar
        </button>
      </div>
    </div>
  );
}
