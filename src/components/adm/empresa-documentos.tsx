"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  TIPOS_DOCUMENTO,
  tipoDocumentoLabel,
  type SituacaoValidade,
} from "@/lib/empresa-shared";

// Repositório de documentos da empresa (BAC_163): upload com versionamento.
// Arquivos até 4 MB vão pelo servidor; maiores vão direto ao R2 (URL assinada).

export type DocVersao = {
  id: string;
  versao: number;
  filename: string;
  tamanho: number;
  validadeEm: string; // YYYY-MM-DD ou ""
  notas: string;
  enviadoPorNome: string;
  criadoTs: number;
};
export type DocGrupo = {
  grupo: string;
  tipo: string;
  titulo: string;
  validade: SituacaoValidade;
  versoes: DocVersao[]; // da mais nova para a mais antiga
};

const LIMITE_SERVIDOR = 4 * 1024 * 1024;
const ACCEPT =
  ".pdf,.doc,.docx,.odt,.xls,.xlsx,.ods,.csv,.txt,image/*,application/pdf";

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});
const fmtDia = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

function tamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function dia(iso: string): string {
  return fmtDia.format(new Date(`${iso}T00:00:00.000Z`));
}

const VALIDADE: Record<SituacaoValidade, { label: string; cls: string } | null> = {
  sem: null,
  ok: { label: "Em dia", cls: "bg-emerald-100 text-emerald-800 ring-emerald-200" },
  vence: { label: "Vence em até 30 dias", cls: "bg-amber-100 text-amber-900 ring-amber-300" },
  vencido: { label: "Vencido", cls: "bg-red-100 text-red-800 ring-red-200" },
};

// Envia um arquivo e registra a versão. Devolve null se der certo, ou o erro.
async function enviarDocumento(
  file: File,
  meta: Record<string, string>,
  onProgresso: (pct: number) => void,
): Promise<string | null> {
  const mime = file.type || "application/octet-stream";

  if (file.size <= LIMITE_SERVIDOR) {
    const form = new FormData();
    form.set("file", file);
    for (const [k, v] of Object.entries(meta)) form.set(k, v);
    const r = await fetch("/api/adm/empresa/documentos", { method: "POST", body: form });
    const j = await r.json().catch(() => ({}));
    return r.ok ? null : j.error || "Não foi possível enviar o arquivo.";
  }

  const pre = await fetch("/api/adm/empresa/documentos/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: file.name, mime, size: file.size }),
  });
  const p = await pre.json().catch(() => ({}));
  if (!pre.ok) return p.error || "Não foi possível preparar o envio.";

  const erroPut = await new Promise<string | null>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", p.url);
    xhr.setRequestHeader("Content-Type", mime);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) onProgresso(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = () =>
      resolve(
        xhr.status >= 200 && xhr.status < 300
          ? null
          : `O armazenamento recusou o envio (HTTP ${xhr.status}). Verifique o CORS do bucket R2.`,
      );
    xhr.onerror = () =>
      resolve("Falha de rede ao enviar ao armazenamento (provável bloqueio de CORS no bucket R2).");
    xhr.send(file);
  });
  if (erroPut) return erroPut;

  const c = await fetch("/api/adm/empresa/documentos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: p.key, filename: file.name, mime, ...meta }),
  });
  const j = await c.json().catch(() => ({}));
  return c.ok ? null : j.error || "Arquivo enviado, mas falhou ao registrar.";
}

function FormEnvio({
  grupo,
  onFeito,
  onCancelar,
}: {
  grupo?: DocGrupo;
  onFeito: () => void;
  onCancelar?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [tipo, setTipo] = useState<string>("certidao");
  const [titulo, setTitulo] = useState("");
  const [validade, setValidade] = useState("");
  const [notas, setNotas] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [pct, setPct] = useState(0);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!file) {
      setErro("Escolha um arquivo.");
      return;
    }
    if (!grupo && !titulo.trim()) {
      setErro("Dê um título ao documento.");
      return;
    }
    setEnviando(true);
    setPct(0);
    try {
      const meta: Record<string, string> = { validadeEm: validade, notas };
      if (grupo) meta.grupo = grupo.grupo;
      else {
        meta.tipo = tipo;
        meta.titulo = titulo;
      }
      const falha = await enviarDocumento(file, meta, setPct);
      if (falha) {
        setErro(falha);
        return;
      }
      setFile(null);
      setTitulo("");
      setValidade("");
      setNotas("");
      if (inputRef.current) inputRef.current.value = "";
      onFeito();
    } catch {
      setErro("Erro de rede. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
      {!grupo && (
        <>
          <label className="block">
            <span className="text-sm font-semibold text-brand-blue">Tipo</span>
            <select className="hce-input mt-1" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_DOCUMENTO.map((t) => (
                <option key={t.valor} value={t.valor}>{t.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-brand-blue">Título</span>
            <input className="hce-input mt-1" value={titulo} maxLength={120}
              placeholder="Ex.: Certidão negativa federal"
              onChange={(e) => setTitulo(e.target.value)} />
          </label>
        </>
      )}
      <label className="block sm:col-span-2">
        <span className="text-sm font-semibold text-brand-blue">Arquivo</span>
        <input ref={inputRef} type="file" accept={ACCEPT}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mt-1 block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-brand-blue file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-amber hover:file:bg-brand-blue-dark" />
        <span className="mt-1 block text-xs text-muted">PDF, imagem ou documento, até 50 MB.</span>
      </label>
      <label className="block">
        <span className="text-sm font-semibold text-brand-blue">Validade (opcional)</span>
        <input type="date" className="hce-input mt-1" value={validade}
          onChange={(e) => setValidade(e.target.value)} />
      </label>
      <label className="block">
        <span className="text-sm font-semibold text-brand-blue">Anotações (opcional)</span>
        <input className="hce-input mt-1" value={notas} maxLength={1000}
          placeholder={grupo ? "O que mudou nesta versão" : ""}
          onChange={(e) => setNotas(e.target.value)} />
      </label>

      {enviando && pct > 0 && (
        <div className="sm:col-span-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-soft">
            <div className="h-full rounded-full bg-brand-blue transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">Enviando… {pct}%</p>
        </div>
      )}
      {erro && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 sm:col-span-2">
          {erro}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={enviando}
          className="rounded-full bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-deep disabled:opacity-60">
          {enviando ? "Enviando…" : grupo ? "Enviar nova versão" : "Enviar documento"}
        </button>
        {onCancelar && (
          <button type="button" onClick={onCancelar} disabled={enviando}
            className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-muted ring-1 ring-line hover:bg-surface-soft">
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

function CartaoDocumento({ g, onMudou }: { g: DocGrupo; onMudou: () => void }) {
  const [novaVersao, setNovaVersao] = useState(false);
  const [historico, setHistorico] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const atual = g.versoes[0];
  const val = VALIDADE[g.validade];

  async function remover(v: DocVersao) {
    const ultima = g.versoes.length === 1;
    const msg = ultima
      ? `Remover "${g.titulo}"? Era a única versão e o documento deixa de existir. Isso não pode ser desfeito.`
      : `Remover a versão ${v.versao} de "${g.titulo}"? Isso não pode ser desfeito.`;
    if (!window.confirm(msg)) return;
    setErro(null);
    setRemovendo(v.id);
    try {
      const r = await fetch(`/api/adm/empresa/documentos/${v.id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(j.error || "Não foi possível remover.");
        return;
      }
      onMudou();
    } catch {
      setErro("Erro de rede. Tente novamente.");
    } finally {
      setRemovendo(null);
    }
  }

  const botao =
    "rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-brand-blue ring-1 ring-line hover:bg-surface-soft";

  return (
    <li className="rounded-2xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-brand-blue">{g.titulo}</p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-800 ring-1 ring-sky-200">
              {tipoDocumentoLabel(g.tipo)}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-200">
              Versão {atual.versao}
            </span>
            {val && (
              <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${val.cls}`}>
                {val.label}
                {atual.validadeEm && ` · ${dia(atual.validadeEm)}`}
              </span>
            )}
          </p>
          <p className="mt-1.5 text-sm text-muted">
            {atual.filename} · {tamanho(atual.tamanho)} · enviado por {atual.enviadoPorNome} em{" "}
            {fmtData.format(atual.criadoTs)}
          </p>
          {atual.notas && <p className="mt-1 text-sm text-muted">“{atual.notas}”</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/adm/empresa/documentos/${atual.id}`} target="_blank" rel="noopener noreferrer" className={botao}>
            Abrir
          </a>
          <a href={`/api/adm/empresa/documentos/${atual.id}?baixar=1`} className={botao}>
            Baixar
          </a>
          <button type="button" onClick={() => setNovaVersao((v) => !v)} className={botao}>
            Nova versão
          </button>
          {g.versoes.length > 1 && (
            <button type="button" onClick={() => setHistorico((v) => !v)} className={botao} aria-expanded={historico}>
              Histórico ({g.versoes.length})
            </button>
          )}
        </div>
      </div>

      {novaVersao && (
        <div className="mt-4 border-t border-line pt-4">
          <FormEnvio grupo={g} onCancelar={() => setNovaVersao(false)}
            onFeito={() => { setNovaVersao(false); onMudou(); }} />
        </div>
      )}

      {historico && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {g.versoes.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span className="min-w-0 text-muted">
                <b className="text-brand-blue">Versão {v.versao}</b> · {v.filename} · {tamanho(v.tamanho)} ·{" "}
                {v.enviadoPorNome}, {fmtData.format(v.criadoTs)}
                {v.validadeEm && ` · validade ${dia(v.validadeEm)}`}
                {v.notas && ` · “${v.notas}”`}
              </span>
              <span className="flex gap-2">
                <a href={`/api/adm/empresa/documentos/${v.id}`} target="_blank" rel="noopener noreferrer" className={botao}>Abrir</a>
                <a href={`/api/adm/empresa/documentos/${v.id}?baixar=1`} className={botao}>Baixar</a>
                <button type="button" disabled={removendo === v.id} onClick={() => remover(v)}
                  className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-60">
                  {removendo === v.id ? "Removendo…" : "Remover"}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {g.versoes.length === 1 && (
        <p className="mt-3">
          <button type="button" disabled={removendo === atual.id} onClick={() => remover(atual)}
            className="text-sm font-semibold text-red-700 underline underline-offset-2 hover:text-red-800 disabled:opacity-60">
            {removendo === atual.id ? "Removendo…" : "Remover documento"}
          </button>
        </p>
      )}
      {erro && (
        <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {erro}
        </p>
      )}
    </li>
  );
}

export function EmpresaDocumentos({
  grupos,
  armazenamentoOk,
}: {
  grupos: DocGrupo[];
  armazenamentoOk: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const mudou = () => router.refresh();

  return (
    <section className="mt-10" aria-labelledby="docs-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="docs-titulo" className="font-display text-xl font-bold text-brand-blue">
            Repositório de documentos
          </h2>
          <p className="mt-1 text-sm text-muted">
            Contrato social, cartão CNPJ, certidões e comprovantes. Cada envio
            vira uma versão; as anteriores ficam no histórico. Só admins veem
            estes arquivos.
          </p>
        </div>
        {armazenamentoOk && (
          <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto}
            className="rounded-full bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-deep">
            {aberto ? "Fechar" : "Enviar documento"}
          </button>
        )}
      </div>

      {!armazenamentoOk && (
        <p role="status" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          O armazenamento de arquivos (Cloudflare R2) ainda não está configurado
          neste ambiente. Defina as variáveis R2_* na Vercel para enviar documentos.
        </p>
      )}

      {aberto && armazenamentoOk && (
        <div className="mt-4 rounded-2xl border border-line bg-white p-5">
          <FormEnvio onCancelar={() => setAberto(false)}
            onFeito={() => { setAberto(false); mudou(); }} />
        </div>
      )}

      {grupos.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-line bg-white px-4 py-8 text-center text-muted">
          Nenhum documento enviado ainda.
        </p>
      ) : (
        <ul className="mt-4 space-y-3 pb-10">
          {grupos.map((g) => (
            <CartaoDocumento key={g.grupo} g={g} onMudou={mudou} />
          ))}
        </ul>
      )}
    </section>
  );
}
