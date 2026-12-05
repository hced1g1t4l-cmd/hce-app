import { requireAdmin } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { r2Configured } from "@/lib/storage";
import { EMPRESA } from "@/lib/site";
import {
  EMPRESA_ID,
  deData,
  situacaoValidade,
  type Cnae,
  type EmpresaForm,
  type Socio,
} from "@/lib/empresa";
import { EmpresaPainel } from "@/components/adm/empresa-painel";
import {
  EmpresaDocumentos,
  type DocGrupo,
} from "@/components/adm/empresa-documentos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata = { robots: { index: false, follow: false } };

// Dados Cadastrais da Empresa + Repositório de Documentos (BAC_163).
// Página restrita ao /adm: aqui (e só aqui) aparece o endereço da empresa.
export default async function AdmEmpresaPage() {
  await requireAdmin();

  const [r, docs] = await Promise.all([
    prisma.empresaDados.findUnique({ where: { id: EMPRESA_ID } }),
    prisma.empresaDocumento.findMany({
      orderBy: [{ grupo: "asc" }, { versao: "desc" }],
    }),
  ]);

  const [municipioPadrao, ufPadrao] = EMPRESA.cidadeUf.split("/");
  const inicial: EmpresaForm = r
    ? {
        razaoSocial: r.razaoSocial,
        nomeFantasia: r.nomeFantasia,
        cnpj: r.cnpj,
        naturezaJuridica: r.naturezaJuridica,
        porte: r.porte,
        dataAbertura: deData(r.dataAbertura),
        capitalSocial: r.capitalSocial ? r.capitalSocial.toFixed(2) : "",
        situacaoCadastral: r.situacaoCadastral,
        situacaoDesde: deData(r.situacaoDesde),
        tipoUnidade: r.tipoUnidade === "filial" ? "filial" : "matriz",
        cnaePrincipal: (r.cnaePrincipal as Cnae | null) ?? null,
        cnaesSecundarias: (r.cnaesSecundarias as Cnae[] | null) ?? [],
        socios: (r.socios as Socio[] | null) ?? [],
        emailInstitucional: r.emailInstitucional,
        telefoneInstitucional: r.telefoneInstitucional,
        emailPrivacidade: r.emailPrivacidade,
        encarregado: r.encarregado,
        municipio: r.municipio,
        uf: r.uf,
        pais: r.pais,
        foro: r.foro,
        logradouro: r.logradouro,
        numero: r.numero,
        complemento: r.complemento,
        bairro: r.bairro,
        cep: r.cep,
      }
    : {
        // Ainda sem cadastro salvo: parte dos valores hoje usados nos documentos.
        razaoSocial: EMPRESA.razaoSocial,
        nomeFantasia: EMPRESA.nomeFantasia,
        cnpj: EMPRESA.cnpj,
        naturezaJuridica: "",
        porte: "",
        dataAbertura: "",
        capitalSocial: "",
        situacaoCadastral: "",
        situacaoDesde: "",
        tipoUnidade: "matriz",
        cnaePrincipal: null,
        cnaesSecundarias: [],
        socios: [],
        emailInstitucional: EMPRESA.emailContato,
        telefoneInstitucional: "",
        emailPrivacidade: EMPRESA.emailPrivacidade,
        encarregado: EMPRESA.encarregado,
        municipio: municipioPadrao,
        uf: ufPadrao,
        pais: EMPRESA.pais,
        foro: EMPRESA.foro,
        logradouro: "",
        numero: "",
        complemento: "",
        bairro: "",
        cep: "",
      };

  // Agrupa as versões por documento (grupo), da mais nova para a mais antiga.
  const porGrupo = new Map<string, DocGrupo>();
  for (const d of docs) {
    const versao = {
      id: d.id,
      versao: d.versao,
      filename: d.filename,
      tamanho: d.tamanho,
      validadeEm: deData(d.validadeEm),
      notas: d.notas ?? "",
      enviadoPorNome: d.enviadoPorNome,
      criadoTs: d.createdAt.getTime(),
    };
    const g = porGrupo.get(d.grupo);
    if (g) g.versoes.push(versao);
    else
      porGrupo.set(d.grupo, {
        grupo: d.grupo,
        tipo: d.tipo,
        titulo: d.titulo,
        validade: "sem",
        versoes: [versao],
      });
  }
  const grupos = [...porGrupo.values()]
    .map((g) => ({
      ...g,
      validade: situacaoValidade(g.versoes[0].validadeEm),
    }))
    .sort((a, b) => b.versoes[0].criadoTs - a.versoes[0].criadoTs);

  return (
    <main className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-2xl font-bold text-brand-blue">
          Dados da empresa
        </h1>
        <p className="mt-1 text-sm text-muted">
          Identidade jurídica da HCE em um só lugar. Os campos de contato e foro
          alimentam os Termos de Uso e o Aviso de Privacidade; o endereço fica
          restrito a este painel.
        </p>

        <EmpresaPainel inicial={inicial} salvo={!!r} />

        <EmpresaDocumentos grupos={grupos} armazenamentoOk={r2Configured()} />
      </div>
    </main>
  );
}
