"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UFS } from "@/lib/localidades";
import { PORTES, type Cnae, type EmpresaForm, type Socio } from "@/lib/empresa-shared";

// Formulário dos dados cadastrais da empresa (BAC_163).
// Os campos de endereço ficam num bloco à parte, marcado como restrito.

const CAMPO = "block text-sm font-semibold text-brand-blue";

function brl(valor: string): string {
  if (!valor) return "";
  return Number(valor).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// "10.000,50" -> "10000.50" (o servidor valida de novo).
function capitalParaApi(texto: string): string {
  const t = texto.replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", ".");
  return t;
}

function Secao({
  titulo,
  nota,
  children,
  restrito,
}: {
  titulo: string;
  nota?: string;
  children: React.ReactNode;
  restrito?: boolean;
}) {
  return (
    <section
      className={
        "rounded-2xl border bg-white p-5 " +
        (restrito ? "border-amber-300 bg-amber-50/40" : "border-line")
      }
    >
      <h2 className="font-display text-base font-bold text-brand-blue">
        {restrito && <span aria-hidden="true">🔒 </span>}
        {titulo}
      </h2>
      {nota && <p className="mt-1 text-sm text-muted">{nota}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function EmpresaPainel({
  inicial,
  salvo,
}: {
  inicial: EmpresaForm;
  salvo: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState<EmpresaForm>(inicial);
  const [capital, setCapital] = useState(brl(inicial.capitalSocial));
  const [colar, setColar] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  function set<K extends keyof EmpresaForm>(k: K, v: EmpresaForm[K]) {
    setF((a) => ({ ...a, [k]: v }));
    setOk(null);
  }

  const principal: Cnae = f.cnaePrincipal ?? { codigo: "", descricao: "" };

  function setSecundaria(i: number, p: Partial<Cnae>) {
    set(
      "cnaesSecundarias",
      f.cnaesSecundarias.map((c, j) => (j === i ? { ...c, ...p } : c)),
    );
  }
  function setSocio(i: number, p: Partial<Socio>) {
    set(
      "socios",
      f.socios.map((s, j) => (j === i ? { ...s, ...p } : s)),
    );
  }

  // Aceita vários códigos de uma vez (separados por vírgula, espaço ou linha).
  function adicionarColados() {
    const codigos = colar.match(/\d{2}\.\d{2}-\d-\d{2}/g) ?? [];
    if (!codigos.length) {
      setErro("Nenhum código no formato 00.00-0-00 foi encontrado no texto.");
      return;
    }
    setErro(null);
    const existentes = new Set([
      principal.codigo,
      ...f.cnaesSecundarias.map((c) => c.codigo),
    ]);
    const novos = [...new Set(codigos)]
      .filter((c) => !existentes.has(c))
      .map((codigo) => ({ codigo, descricao: "" }));
    set("cnaesSecundarias", [...f.cnaesSecundarias, ...novos]);
    setColar("");
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setOk(null);
    setSalvando(true);
    try {
      const r = await fetch("/api/adm/empresa", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...f,
          capitalSocial: capitalParaApi(capital),
          cnaePrincipal: principal.codigo ? principal : null,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(j.error || "Não foi possível salvar.");
        return;
      }
      setOk(
        "Dados salvos. Os Termos de Uso e o Aviso de Privacidade já refletem a mudança.",
      );
      router.refresh();
    } catch {
      setErro("Erro de rede. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  // Prévia exata do que os documentos legais mostram (sem endereço).
  const previa =
    `${f.razaoSocial || f.nomeFantasia}` +
    (f.razaoSocial && f.nomeFantasia !== f.razaoSocial
      ? ` (nome fantasia “${f.nomeFantasia}”)`
      : "") +
    (f.cnpj ? `, inscrita no CNPJ sob o nº ${f.cnpj}` : "") +
    `, ${f.municipio}/${f.uf} — ${f.pais}`;

  return (
    <form onSubmit={salvar} className="mt-6 space-y-5">
      {!salvo && (
        <p
          role="status"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900"
        >
          Cadastro ainda não salvo. Os campos abaixo vêm dos valores hoje usados
          nos documentos; complete e salve.
        </p>
      )}

      <Secao titulo="Identificação">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className={CAMPO}>Razão social</span>
            <input className="hce-input mt-1" value={f.razaoSocial} maxLength={200}
              onChange={(e) => set("razaoSocial", e.target.value)} required />
          </label>
          <label>
            <span className={CAMPO}>Nome fantasia</span>
            <input className="hce-input mt-1" value={f.nomeFantasia} maxLength={120}
              onChange={(e) => set("nomeFantasia", e.target.value)} required />
          </label>
          <label>
            <span className={CAMPO}>CNPJ</span>
            <input className="hce-input mt-1" value={f.cnpj} maxLength={30}
              inputMode="numeric" placeholder="00.000.000/0000-00"
              onChange={(e) => set("cnpj", e.target.value)} required />
          </label>
          <label>
            <span className={CAMPO}>Natureza jurídica</span>
            <input className="hce-input mt-1" value={f.naturezaJuridica} maxLength={120}
              onChange={(e) => set("naturezaJuridica", e.target.value)} />
          </label>
          <label>
            <span className={CAMPO}>Porte</span>
            <select className="hce-input mt-1" value={f.porte}
              onChange={(e) => set("porte", e.target.value)}>
              <option value="">Não informado</option>
              {PORTES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={CAMPO}>Tipo</span>
            <select className="hce-input mt-1" value={f.tipoUnidade}
              onChange={(e) => set("tipoUnidade", e.target.value as "matriz" | "filial")}>
              <option value="matriz">Matriz</option>
              <option value="filial">Filial</option>
            </select>
          </label>
          <label>
            <span className={CAMPO}>Data de abertura</span>
            <input type="date" className="hce-input mt-1" value={f.dataAbertura}
              onChange={(e) => set("dataAbertura", e.target.value)} />
          </label>
          <label>
            <span className={CAMPO}>Capital social (R$)</span>
            <input className="hce-input mt-1" value={capital} inputMode="decimal"
              placeholder="10.000,00"
              onChange={(e) => { setCapital(e.target.value); setOk(null); }} />
          </label>
          <label>
            <span className={CAMPO}>Situação cadastral</span>
            <input className="hce-input mt-1" value={f.situacaoCadastral} maxLength={60}
              placeholder="Ativa"
              onChange={(e) => set("situacaoCadastral", e.target.value)} />
          </label>
          <label>
            <span className={CAMPO}>Situação desde</span>
            <input type="date" className="hce-input mt-1" value={f.situacaoDesde}
              onChange={(e) => set("situacaoDesde", e.target.value)} />
          </label>
        </div>
      </Secao>

      <Secao titulo="Atividades (CNAE)">
        <div className="grid gap-4 sm:grid-cols-[11rem_1fr]">
          <label>
            <span className={CAMPO}>CNAE principal</span>
            <input className="hce-input mt-1" value={principal.codigo} maxLength={12}
              placeholder="00.00-0-00"
              onChange={(e) => set("cnaePrincipal", { ...principal, codigo: e.target.value })} />
          </label>
          <label>
            <span className={CAMPO}>Descrição</span>
            <input className="hce-input mt-1" value={principal.descricao} maxLength={200}
              onChange={(e) => set("cnaePrincipal", { ...principal, descricao: e.target.value })} />
          </label>
        </div>

        <p className={CAMPO + " mt-5"}>
          CNAEs secundárias ({f.cnaesSecundarias.length})
        </p>
        <ul className="mt-2 space-y-2">
          {f.cnaesSecundarias.map((c, i) => (
            <li key={i} className="grid gap-2 sm:grid-cols-[11rem_1fr_auto]">
              <input className="hce-input" value={c.codigo} maxLength={12}
                aria-label={`Código da CNAE secundária ${i + 1}`}
                onChange={(e) => setSecundaria(i, { codigo: e.target.value })} />
              <input className="hce-input" value={c.descricao} maxLength={200}
                placeholder="Descrição (opcional)"
                aria-label={`Descrição da CNAE secundária ${i + 1}`}
                onChange={(e) => setSecundaria(i, { descricao: e.target.value })} />
              <button type="button"
                onClick={() => set("cnaesSecundarias", f.cnaesSecundarias.filter((_, j) => j !== i))}
                className="rounded-full px-3 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50">
                Remover
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <textarea className="hce-input min-h-11 flex-1" rows={2} value={colar}
            placeholder="Cole vários códigos de uma vez (ex.: 63.19-4-00, 85.99-6-04)"
            aria-label="Colar vários códigos de CNAE"
            onChange={(e) => setColar(e.target.value)} />
          <button type="button" onClick={adicionarColados} disabled={!colar.trim()}
            className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand-blue ring-1 ring-line hover:bg-surface-soft disabled:opacity-50">
            Adicionar códigos
          </button>
          <button type="button"
            onClick={() => set("cnaesSecundarias", [...f.cnaesSecundarias, { codigo: "", descricao: "" }])}
            className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand-blue ring-1 ring-line hover:bg-surface-soft">
            + Uma linha
          </button>
        </div>
      </Secao>

      <Secao titulo="Quadro societário">
        <ul className="space-y-2">
          {f.socios.map((s, i) => (
            <li key={i} className="grid gap-2 sm:grid-cols-[1fr_14rem_auto]">
              <input className="hce-input" value={s.nome} maxLength={120} placeholder="Nome"
                aria-label={`Nome do sócio ${i + 1}`}
                onChange={(e) => setSocio(i, { nome: e.target.value })} />
              <input className="hce-input" value={s.qualificacao} maxLength={80}
                placeholder="Qualificação (ex.: Sócio-Administrador)"
                aria-label={`Qualificação do sócio ${i + 1}`}
                onChange={(e) => setSocio(i, { qualificacao: e.target.value })} />
              <button type="button"
                onClick={() => set("socios", f.socios.filter((_, j) => j !== i))}
                className="rounded-full px-3 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50">
                Remover
              </button>
            </li>
          ))}
        </ul>
        <button type="button"
          onClick={() => set("socios", [...f.socios, { nome: "", qualificacao: "" }])}
          className="mt-3 rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand-blue ring-1 ring-line hover:bg-surface-soft">
          + Adicionar sócio
        </button>
      </Secao>

      <Secao
        titulo="Contato e localização nos documentos legais"
        nota="Estes campos aparecem nos Termos de Uso e no Aviso de Privacidade. Aqui entra só o município/UF e o foro, nunca o endereço."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className={CAMPO}>E-mail institucional</span>
            <input type="email" className="hce-input mt-1" value={f.emailInstitucional}
              maxLength={160} onChange={(e) => set("emailInstitucional", e.target.value)} />
          </label>
          <label>
            <span className={CAMPO}>Telefone institucional</span>
            <input className="hce-input mt-1" value={f.telefoneInstitucional} maxLength={30}
              inputMode="tel" onChange={(e) => set("telefoneInstitucional", e.target.value)} />
            <span className="mt-1 block text-xs text-muted">
              Só para registro interno; não aparece nos documentos.
            </span>
          </label>
          <label>
            <span className={CAMPO}>E-mail de privacidade (LGPD)</span>
            <input type="email" className="hce-input mt-1" value={f.emailPrivacidade}
              maxLength={160} onChange={(e) => set("emailPrivacidade", e.target.value)} />
          </label>
          <label>
            <span className={CAMPO}>Encarregado(a) de dados (opcional)</span>
            <input className="hce-input mt-1" value={f.encarregado} maxLength={120}
              onChange={(e) => set("encarregado", e.target.value)} />
            <span className="mt-1 block text-xs text-muted">
              Em branco: os documentos citam só o canal de privacidade.
            </span>
          </label>
          <label>
            <span className={CAMPO}>Município</span>
            <input className="hce-input mt-1" value={f.municipio} maxLength={80}
              onChange={(e) => set("municipio", e.target.value)} required />
          </label>
          <label>
            <span className={CAMPO}>UF</span>
            <select className="hce-input mt-1" value={f.uf}
              onChange={(e) => set("uf", e.target.value)} required>
              {UFS.map((u) => (
                <option key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={CAMPO}>País</span>
            <input className="hce-input mt-1" value={f.pais} maxLength={60}
              onChange={(e) => set("pais", e.target.value)} required />
          </label>
          <label className="sm:col-span-2">
            <span className={CAMPO}>Foro eleito</span>
            <input className="hce-input mt-1" value={f.foro} maxLength={160}
              onChange={(e) => set("foro", e.target.value)} required />
          </label>
        </div>
        <div className="mt-4 rounded-xl bg-surface-soft px-4 py-3 text-sm">
          <p className="font-semibold text-brand-blue">
            Como a empresa aparece nos documentos
          </p>
          <p className="mt-1 text-muted">{previa}.</p>
          <p className="mt-1 text-muted">
            Foro: {f.foro}. Contato: {f.emailInstitucional || "—"}.
          </p>
        </div>
      </Secao>

      <Secao
        restrito
        titulo="Endereço da sede (restrito)"
        nota="Visível só aqui no /adm. Não é publicado em nenhuma página do site nem nos Termos de Uso ou no Aviso de Privacidade."
      >
        <div className="grid gap-4 sm:grid-cols-6">
          <label className="sm:col-span-4">
            <span className={CAMPO}>Logradouro</span>
            <input className="hce-input mt-1" value={f.logradouro} maxLength={150}
              autoComplete="off" onChange={(e) => set("logradouro", e.target.value)} />
          </label>
          <label className="sm:col-span-2">
            <span className={CAMPO}>Número</span>
            <input className="hce-input mt-1" value={f.numero} maxLength={20}
              autoComplete="off" onChange={(e) => set("numero", e.target.value)} />
          </label>
          <label className="sm:col-span-3">
            <span className={CAMPO}>Complemento</span>
            <input className="hce-input mt-1" value={f.complemento} maxLength={80}
              autoComplete="off" onChange={(e) => set("complemento", e.target.value)} />
          </label>
          <label className="sm:col-span-2">
            <span className={CAMPO}>Bairro</span>
            <input className="hce-input mt-1" value={f.bairro} maxLength={80}
              autoComplete="off" onChange={(e) => set("bairro", e.target.value)} />
          </label>
          <label className="sm:col-span-1">
            <span className={CAMPO}>CEP</span>
            <input className="hce-input mt-1" value={f.cep} maxLength={12}
              inputMode="numeric" autoComplete="off" placeholder="00000-000"
              onChange={(e) => set("cep", e.target.value)} />
          </label>
        </div>
      </Secao>

      {erro && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800">
          {ok}
        </p>
      )}

      <button type="submit" disabled={salvando}
        className="rounded-full bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-deep disabled:opacity-60">
        {salvando ? "Salvando…" : "Salvar dados da empresa"}
      </button>
    </form>
  );
}
