import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { getAdmin, logAdm } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/anti-bot";
import {
  CAMPOS_ENDERECO_RESTRITO,
  EMPRESA_ID,
  paraData,
  validarEmpresa,
} from "@/lib/empresa";

// BAC_163 — grava os dados cadastrais da empresa (linha única).
// Protegido pelo login do /adm. Ao salvar, revalida os documentos legais que
// leem estes dados (Termos de Uso e Aviso de Privacidade).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const admin = await getAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  if (admin.precisaTrocarSenha) {
    return NextResponse.json(
      { error: "Troque a sua senha antes de continuar." },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Envio inválido" }, { status: 400 });
  }
  const v = validarEmpresa(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const d = v.dados;

  const dados = {
    razaoSocial: d.razaoSocial,
    nomeFantasia: d.nomeFantasia,
    cnpj: d.cnpj,
    naturezaJuridica: d.naturezaJuridica,
    porte: d.porte,
    dataAbertura: paraData(d.dataAbertura),
    capitalSocial: d.capitalSocial ? new Prisma.Decimal(d.capitalSocial) : null,
    situacaoCadastral: d.situacaoCadastral,
    situacaoDesde: paraData(d.situacaoDesde),
    tipoUnidade: d.tipoUnidade,
    cnaePrincipal: d.cnaePrincipal
      ? (d.cnaePrincipal as unknown as Prisma.InputJsonValue)
      : Prisma.JsonNull,
    cnaesSecundarias: d.cnaesSecundarias as unknown as Prisma.InputJsonValue,
    socios: d.socios as unknown as Prisma.InputJsonValue,
    emailInstitucional: d.emailInstitucional,
    telefoneInstitucional: d.telefoneInstitucional,
    emailPrivacidade: d.emailPrivacidade,
    encarregado: d.encarregado,
    municipio: d.municipio,
    uf: d.uf,
    pais: d.pais,
    foro: d.foro,
    logradouro: d.logradouro,
    numero: d.numero,
    complemento: d.complemento,
    bairro: d.bairro,
    cep: d.cep,
    atualizadoPorNome: admin.nome,
  };

  // Auditoria: grava QUAIS campos mudaram, nunca o valor do endereço.
  const antes = await prisma.empresaDados.findUnique({ where: { id: EMPRESA_ID } });
  const mudou: string[] = [];
  if (antes) {
    const norm = (x: unknown): string => {
      if (x == null || x === Prisma.JsonNull) return "";
      if (x instanceof Date) return x.toISOString().slice(0, 10);
      if (x instanceof Prisma.Decimal) return x.toFixed(2);
      return typeof x === "object" ? JSON.stringify(x) : String(x);
    };
    for (const k of Object.keys(dados) as (keyof typeof dados)[]) {
      if (k === "atualizadoPorNome") continue;
      if (norm((antes as Record<string, unknown>)[k]) !== norm(dados[k])) mudou.push(k);
    }
  }

  await prisma.empresaDados.upsert({
    where: { id: EMPRESA_ID },
    create: { id: EMPRESA_ID, ...dados },
    update: dados,
  });

  const campos = mudou.map((k) =>
    (CAMPOS_ENDERECO_RESTRITO as readonly string[]).includes(k) ? `${k}(restrito)` : k,
  );
  await logAdm({
    adminId: admin.id,
    adminLogin: admin.login,
    acao: "empresa.salvar",
    detalhe: antes
      ? campos.length
        ? `Alterou: ${campos.join(", ")}`
        : "Salvou sem alterações"
      : "Criou o cadastro da empresa",
    ip: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });

  // Os documentos legais refletem a mudança.
  revalidatePath("/termos-de-uso");
  revalidatePath("/privacidade");

  return NextResponse.json({ ok: true, alterados: mudou.length });
}
