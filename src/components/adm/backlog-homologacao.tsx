"use client";

import { useState } from "react";
import { EVENTO_LABEL, type EventoTipo, type HomologacaoAcao } from "@/lib/backlog";

// Fluxo de homologacao do item de backlog: botoes por status, modal de motivo
// (nao homologado) e historico de ciclos. A logica/permissoes ficam na API
// (/api/adm/backlog/[id]/homologacao); aqui e so interface.

export type EventoRow = {
  id: string;
  tipo: string;
  ciclo: number;
  motivo: string | null;
  detalhe: string | null;
  autorNome: string;
  quando: string;
};

export type HmlItem = {
  id: string;
  codigo: string;
  titulo: string;
  status: string;
  ramoHml: string | null;
  cicloHml: number;
  caminhoHml: string | null;
  hmlUrl: string | null;
  hmlEstado: string | null;
  eventos: EventoRow[];
};

const ESTADO_PREVIEW: Record<string, { texto: string; cls: string }> = {
  pronto: { texto: "Pronto para testar", cls: "bg-emerald-100 text-emerald-800" },
  pendente: { texto: "Compilando na Vercel…", cls: "bg-amber-100 text-amber-800" },
  falhou: { texto: "Falha no build", cls: "bg-red-100 text-red-800" },
  sem_deploy: { texto: "Aguardando a Vercel criar o ambiente", cls: "bg-slate-100 text-slate-700" },
  indisponivel: { texto: "Estado indisponível (verifique o GITHUB_TOKEN)", cls: "bg-slate-100 text-slate-700" },
};

export async function chamarHml(
  id: string,
  acao: HomologacaoAcao,
  extra: Record<string, unknown> = {},
): Promise<{ ok: boolean; status: number; error?: string; aceito?: boolean }> {
  try {
    const res = await fetch(`/api/adm/backlog/${id}/homologacao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao, ...extra }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      error?: string;
      aceito?: boolean;
    };
    return { ok: res.ok, status: res.status, error: d.error, aceito: d.aceito };
  } catch {
    return { ok: false, status: 0, error: "Falha de conexão. Tente novamente." };
  }
}

// Pergunta a pagina que o link de homologacao deve abrir. null = cancelou.
function pedirCaminho(pergunta: string, atual: string | null): string | null {
  const r = window.prompt(
    `${pergunta}\n\nPágina para testar (opcional), ex.: /adm/pautas. Deixe vazio para abrir a home.`,
    atual ?? "",
  );
  return r === null ? null : r.trim();
}

// ------------------------------------------------------------------ botoes

export function HmlAcoes({
  it,
  busy,
  onMutou,
  onErro,
}: {
  it: HmlItem;
  busy: boolean;
  onMutou: () => void;
  // O erro e exibido pelo card, abaixo da linha de botoes (fora do flex dos
  // botoes, para nao desmontar o layout).
  onErro: (mensagem: string | null) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const setErro = onErro;
  const [modal, setModal] = useState<"reprovar" | "motivo" | null>(null);
  const trava = busy || ocupado;

  async function rodar(acao: HomologacaoAcao, extra: Record<string, unknown> = {}) {
    setOcupado(true);
    setErro(null);
    const r = await chamarHml(it.id, acao, extra);
    setOcupado(false);
    if (!r.ok) setErro(r.error ?? "Não foi possível concluir a ação.");
    // Atualiza a lista quando o item mudou (inclusive aceito com falha de
    // publicação) e quando a tela estava desatualizada (409: outro admin, outra
    // aba ou o script já mudou o status).
    if (r.ok || r.aceito || r.status === 409) onMutou();
    return r.ok;
  }

  const base =
    "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60";

  return (
    <>
      {it.status === "em_homologacao" && (
        <>
          {it.hmlUrl && (
            <a
              href={it.hmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${base} bg-violet-600 text-white hover:bg-violet-700`}
            >
              Abrir homologação ↗
            </a>
          )}
          <button
            type="button"
            disabled={trava}
            onClick={() => {
              if (
                window.confirm(
                  `Aceitar ${it.codigo}? As alterações serão publicadas em PRODUÇÃO agora.`,
                )
              ) {
                void rodar("homologar");
              }
            }}
            className={`${base} bg-emerald-600 text-white hover:bg-emerald-700`}
          >
            {ocupado ? "Publicando…" : "Homologado ✓"}
          </button>
          <button
            type="button"
            disabled={trava}
            onClick={() => setModal("reprovar")}
            className={`${base} text-red-600 ring-1 ring-red-200 hover:bg-red-50`}
          >
            Não homologado
          </button>
        </>
      )}

      {it.status === "nao_homologado" && (
        <>
          <button
            type="button"
            disabled={trava}
            onClick={() => setModal("motivo")}
            className={`${base} text-brand-blue ring-1 ring-line hover:bg-surface-soft`}
          >
            Editar motivos
          </button>
          <button
            type="button"
            disabled={trava}
            onClick={() => void rodar("iniciar_ajustes")}
            className={`${base} bg-orange-600 text-white hover:bg-orange-700`}
          >
            Iniciar ajustes
          </button>
        </>
      )}

      {it.status === "em_ajustes" && (
        <button
          type="button"
          disabled={trava}
          onClick={() => {
            const caminho = pedirCaminho(
              `Liberar ${it.codigo} para homologação de novo (ciclo ${it.cicloHml + 1})? O ramo ${it.ramoHml ?? ""} precisa estar atualizado no GitHub.`,
              it.caminhoHml,
            );
            if (caminho !== null) void rodar("liberar", { caminho });
          }}
          className={`${base} bg-violet-600 text-white hover:bg-violet-700`}
        >
          Liberar para homologação
        </button>
      )}

      {it.status === "em_andamento" && (
        <button
          type="button"
          disabled={trava}
          onClick={() => {
            const caminho = pedirCaminho(
              `Liberar ${it.codigo} para homologação? As alterações precisam estar no ramo hml/bac-NNN no GitHub.`,
              it.caminhoHml,
            );
            if (caminho !== null) void rodar("liberar", { caminho });
          }}
          className={`${base} bg-violet-600 text-white hover:bg-violet-700`}
        >
          Liberar para homologação
        </button>
      )}

      {it.status === "homologado" && (
        <>
          <button
            type="button"
            disabled={trava}
            onClick={() => void rodar("publicar")}
            className={`${base} bg-teal-600 text-white hover:bg-teal-700`}
          >
            {ocupado ? "Publicando…" : "Tentar publicar de novo"}
          </button>
          <button
            type="button"
            disabled={trava}
            onClick={() => void rodar("iniciar_ajustes")}
            className={`${base} text-orange-700 ring-1 ring-orange-200 hover:bg-orange-50`}
          >
            Voltar para ajustes
          </button>
        </>
      )}


      {modal && (
        <MotivoModal
          titulo={
            modal === "reprovar"
              ? `Não homologado — ${it.codigo}`
              : `Editar motivos — ${it.codigo}`
          }
          rotuloEnviar={modal === "reprovar" ? "Registrar reprovação" : "Salvar motivos"}
          inicial={
            modal === "motivo"
              ? ([...it.eventos]
                  .reverse()
                  .find((e) => e.tipo === "nao_homologado" && e.ciclo === it.cicloHml)
                  ?.motivo ?? "")
              : ""
          }
          onFechar={() => setModal(null)}
          onEnviar={async (motivo) => {
            const ok = await rodar(modal === "reprovar" ? "reprovar" : "editar_motivo", {
              motivo,
            });
            if (ok) setModal(null);
            return ok;
          }}
        />
      )}
    </>
  );
}

function MotivoModal({
  titulo,
  rotuloEnviar,
  inicial,
  onFechar,
  onEnviar,
}: {
  titulo: string;
  rotuloEnviar: string;
  inicial: string;
  onFechar: () => void;
  onEnviar: (motivo: string) => Promise<boolean>;
}) {
  const [texto, setTexto] = useState(inicial);
  const [enviando, setEnviando] = useState(false);
  const curto = texto.trim().length < 5;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !enviando) onFechar();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onSubmit={async (e) => {
          e.preventDefault();
          if (curto) return;
          setEnviando(true);
          await onEnviar(texto.trim());
          setEnviando(false);
        }}
        className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2 className="font-display text-lg font-bold text-brand-blue">{titulo}</h2>
        <label className="mt-4 block">
          <span className="font-display text-sm font-semibold text-brand-blue">
            Motivos
          </span>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={6}
            maxLength={5000}
            autoFocus
            placeholder="O que não está como esperado? Seja específico: tela, passo e resultado esperado."
            className="hce-input mt-1.5 resize-y"
          />
          <span className="mt-1 block text-xs text-muted">
            Fica registrado no histórico do item (mínimo 5 caracteres).
          </span>
        </label>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="submit"
            disabled={curto || enviando}
            className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
          >
            {enviando ? "Salvando…" : rotuloEnviar}
          </button>
          <button
            type="button"
            onClick={onFechar}
            disabled={enviando}
            className="rounded-full px-4 py-2.5 text-sm font-semibold text-muted transition-colors hover:bg-surface-soft"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}

// --------------------------------------------------------------- historico

export function HmlDetalhes({
  it,
  onMutou,
}: {
  it: HmlItem;
  onMutou: () => void;
}) {
  const temHistorico = it.eventos.length > 0;
  if (!temHistorico && !it.ramoHml) return null;

  // Agrupa por ciclo (mais recente primeiro); dentro do ciclo, cronologico.
  const ciclos = Array.from(new Set(it.eventos.map((e) => e.ciclo))).sort(
    (a, b) => b - a,
  );
  const estado = it.hmlEstado ? ESTADO_PREVIEW[it.hmlEstado] : null;

  return (
    <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/50 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h4 className="font-display text-sm font-bold text-violet-900">
          Homologação
        </h4>
        {it.ramoHml && (
          <code className="rounded bg-white px-1.5 py-0.5 text-xs text-ink ring-1 ring-line">
            {it.ramoHml}
          </code>
        )}
        {estado && (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${estado.cls}`}>
            {estado.texto}
          </span>
        )}
        {it.hmlUrl && (
          <a
            href={it.hmlUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-violet-700 underline-offset-2 hover:underline"
          >
            Abrir ambiente ↗
          </a>
        )}
      </div>

      {(it.status === "em_homologacao" ||
        it.status === "em_ajustes" ||
        it.status === "nao_homologado") && (
        <CaminhoEditor it={it} onMutou={onMutou} />
      )}

      {!temHistorico && (
        <p className="mt-2 text-xs text-muted">Ainda sem histórico.</p>
      )}

      {ciclos.map((c) => (
        <div key={c} className="mt-3">
          <p className="text-xs font-bold tracking-wide text-violet-900 uppercase">
            {c > 0 ? `Ciclo ${c}` : "Antes da homologação"}
          </p>
          <ol className="mt-1.5 space-y-2 border-l-2 border-violet-200 pl-3">
            {it.eventos
              .filter((e) => e.ciclo === c)
              .map((e) => (
                <li key={e.id} className="text-xs">
                  <p className="text-ink">
                    <b>{EVENTO_LABEL[e.tipo as EventoTipo] ?? e.tipo}</b>{" "}
                    <span className="text-muted">
                      · {e.autorNome} · {e.quando}
                    </span>
                  </p>
                  {e.motivo && (
                    <p className="mt-1 whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-ink ring-1 ring-red-100">
                      {e.motivo}
                    </p>
                  )}
                  {e.detalhe && (
                    <p className="mt-0.5 whitespace-pre-wrap text-muted">
                      {e.detalhe}
                    </p>
                  )}
                </li>
              ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function CaminhoEditor({ it, onMutou }: { it: HmlItem; onMutou: () => void }) {
  const [valor, setValor] = useState(it.caminhoHml ?? "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const mudou = valor.trim() !== (it.caminhoHml ?? "");

  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setSalvando(true);
        setErro(null);
        const r = await chamarHml(it.id, "definir_caminho", { caminho: valor.trim() });
        setSalvando(false);
        if (!r.ok) return setErro(r.error ?? "Não foi possível salvar.");
        onMutou();
      }}
    >
      <label className="block">
        <span className="text-xs font-semibold text-violet-900">
          Página para testar
        </span>
        <input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          maxLength={200}
          placeholder="/adm/pautas (vazio = home)"
          className="hce-input mt-1 w-64 py-1.5 font-mono text-xs"
        />
      </label>
      <button
        type="submit"
        disabled={salvando || !mudou}
        className="rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 disabled:opacity-60"
      >
        {salvando ? "Salvando…" : "Salvar página"}
      </button>
      {erro && (
        <p role="alert" className="basis-full text-xs font-medium text-red-700">
          {erro}
        </p>
      )}
    </form>
  );
}
