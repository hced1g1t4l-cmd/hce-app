// Configuracoes centrais do site HCE (links, contatos, redes).

// WhatsApp removido do site neste primeiro momento (sera adicionado depois,
// quando a HCE tiver o numero/chip oficial). Os CTAs apontam para o
// formulario "Fale com a HCE" (/fale-com-a-hce).

export const SITE_URL = "https://www.hcegastronomia.com";
export const SITE_NAME = "HCE Gastronomia";

export const EMAIL_CONTATO = "contato@hcegastronomia.com";

// Canal para o titular exercer direitos de dados (LGPD). Enquanto não houver
// caixa dedicada (ex.: privacidade@), usamos o e-mail de contato oficial.
export const EMAIL_PRIVACIDADE = "contato@hcegastronomia.com";

/**
 * Identidade jurídica — VALORES PADRÃO (reserva).
 *
 * A fonte única passou a ser o módulo /adm/empresa (BAC_163), lido por
 * `getEmpresaPublica()` em src/lib/empresa.ts. Este objeto só vale quando ainda
 * não há registro no banco (ou ele está indisponível), para os Termos de Uso e o
 * Aviso de Privacidade nunca ficarem em branco. Edite os dados em /adm/empresa,
 * não aqui.
 *
 * PRIVACIDADE DO ENDEREÇO: o logradouro (rua, número, complemento, bairro e CEP)
 * é restrito ao /adm e NÃO existe neste objeto de propósito. Nos documentos
 * públicos aparecem no máximo município/UF e o foro.
 */
export const EMPRESA = {
  nomeFantasia: "HCE Gastronomia",
  razaoSocial: "HCE - Hospitalidade, Consultoria e Gastronomia Ltda.",
  cnpj: "68.499.021/0001-37",
  cidadeUf: "Rio de Janeiro/RJ",
  pais: "Brasil",
  foro: "Comarca da Capital do Estado do Rio de Janeiro",
  emailContato: EMAIL_CONTATO,
  emailPrivacidade: EMAIL_PRIVACIDADE,
  // Encarregado(a) pelo tratamento de dados (DPO). Vazio = canal de privacidade.
  encarregado: "",
};

// Vigência dos documentos legais. Atualize a data e a versão a cada revisão.
export const LEGAL_ATUALIZACAO = "23 de agosto de 2026";
export const LEGAL_VERSAO = "1.1";

// Vigência própria do Aviso de Privacidade (BAC_118): ele muda em ritmo
// diferente dos Termos de Uso, que seguem em LEGAL_*. Versão 1.2: dados da
// empresa conferidos na Receita; sem Encarregado nomeado (canal de privacidade).
export const PRIVACIDADE_ATUALIZACAO = "4 de dezembro de 2026";
export const PRIVACIDADE_VERSAO = "1.2";

// Redes sociais oficiais (fonte: "REDES SOCIAIS HCE GASTRONOMIA.pdf").
export const SOCIALS = [
  { label: "Instagram", href: "https://www.instagram.com/hcegastronomia/" },
  { label: "TikTok", href: "https://www.tiktok.com/@hce.gastronomia" },
  { label: "YouTube", href: "https://youtube.com/@hcegastronomia" },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/hce-gastronomia/" },
  {
    label: "Facebook",
    href: "https://www.facebook.com/profile.php?id=61591842090380",
  },
  { label: "X", href: "https://x.com/hcegastronomia" },
] as const;
