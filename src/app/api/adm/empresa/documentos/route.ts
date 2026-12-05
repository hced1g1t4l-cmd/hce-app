import crypto from "crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getAdmin, logAdm, type AdminSessao } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/anti-bot";
import {
  deleteObject,
  objectSize,
  putObject,
  r2Configured,
} from "@/lib/storage";
import { MAX_BYTES, sanitize, tipoPermitido } from "@/lib/midia";
import {
  PREFIXO_KEY_EMPRESA,
  dataValida,
  keyEmpresaValida,
  paraData,
  textoLivre,
  tipoDocumentoValido,
} from "@/lib/empresa";

// BAC_163 — registra uma nova VERSÃO de documento da empresa.
// Dois fluxos de POST (como na biblioteca de mídia):
//  - JSON            -> confirmação: o arquivo já está no R2 (URL assinada).
//  - multipart/form  -> o servidor envia ao R2 (arquivos pequenos, até 4 MB; é o
//                       caminho que não depende de CORS do bucket).
// Só admin logado. Os arquivos NUNCA são públicos: abrem por /api/adm/empresa/documentos/{id}.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SERVIDOR = 4 * 1024 * 1024;

type Meta = {
  tipo?: unknown;
  titulo?: unknown;
  grupo?: unknown;
  validadeEm?: unknown;
  notas?: unknown;
};

async function registrar(
  admin: AdminSessao,
  req: Request,
  arq: { key: string; filename: string; mime: string; tamanho: number },
  meta: Meta,
): Promise<NextResponse> {
  const validade = textoLivre(meta.validadeEm, 10) ?? "";
  if (validade && !dataValida(validade)) {
    return NextResponse.json({ error: "Data de validade inválida." }, { status: 400 });
  }
  const notas = textoLivre(meta.notas, 1000);
  if (notas === null) {
    return NextResponse.json({ error: "Anotações muito longas (máximo 1000)." }, { status: 400 });
  }

  // Nova versão de um documento existente herda tipo e título do grupo.
  let grupo = typeof meta.grupo === "string" ? meta.grupo : "";
  let tipo: string;
  let titulo: string;
  if (grupo) {
    const ultima = await prisma.empresaDocumento.findFirst({
      where: { grupo },
      orderBy: { versao: "desc" },
      select: { tipo: true, titulo: true },
    });
    if (!ultima) {
      return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
    }
    tipo = ultima.tipo;
    titulo = ultima.titulo;
  } else {
    if (!tipoDocumentoValido(meta.tipo)) {
      return NextResponse.json({ error: "Escolha o tipo do documento." }, { status: 400 });
    }
    const t = textoLivre(meta.titulo, 120);
    if (t === null) {
      return NextResponse.json({ error: "Título muito longo (máximo 120)." }, { status: 400 });
    }
    tipo = meta.tipo;
    titulo = t || arq.filename.slice(0, 120);
    grupo = crypto.randomUUID();
  }

  const ultimaVersao = await prisma.empresaDocumento.aggregate({
    where: { grupo },
    _max: { versao: true },
  });
  const versao = (ultimaVersao._max.versao ?? 0) + 1;

  try {
    const doc = await prisma.empresaDocumento.create({
      data: {
        grupo,
        versao,
        tipo,
        titulo,
        key: arq.key,
        filename: arq.filename,
        mime: arq.mime,
        tamanho: arq.tamanho,
        validadeEm: paraData(validade),
        notas: notas || null,
        enviadoPorNome: admin.nome,
      },
    });
    await logAdm({
      adminId: admin.id,
      adminLogin: admin.login,
      acao: "empresa.documento.enviar",
      detalhe: `${titulo} · versão ${versao}`,
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return NextResponse.json({ id: doc.id, grupo, versao });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Outra versão foi enviada ao mesmo tempo. Tente de novo." },
        { status: 409 },
      );
    }
    throw e;
  }
}

export async function POST(req: Request) {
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
  if (!r2Configured()) {
    return NextResponse.json(
      {
        error:
          "Armazenamento (Cloudflare R2) ainda não configurado. Defina as variáveis R2_* na Vercel.",
      },
      { status: 503 },
    );
  }

  const contentType = req.headers.get("content-type") || "";

  // -------- Fluxo 1: confirmação (arquivo já no R2) --------
  if (contentType.includes("application/json")) {
    const body = (await req.json().catch(() => null)) as
      | (Meta & { key?: string; filename?: string; mime?: string })
      | null;
    if (!body) return NextResponse.json({ error: "Envio inválido" }, { status: 400 });
    if (!keyEmpresaValida(body.key)) {
      return NextResponse.json({ error: "Chave inválida" }, { status: 400 });
    }
    const filename = (body.filename || "arquivo").trim().slice(0, 200);
    const mime = (body.mime || "application/octet-stream").trim();
    if (!tipoPermitido(mime, filename)) {
      return NextResponse.json({ error: "Tipo de arquivo não permitido." }, { status: 415 });
    }
    // O tamanho vem do próprio R2, não do cliente; e prova que o envio aconteceu.
    let tamanho: number | null;
    try {
      tamanho = await objectSize(body.key);
    } catch {
      return NextResponse.json(
        { error: "Não foi possível conferir o arquivo no armazenamento." },
        { status: 502 },
      );
    }
    if (tamanho === null || tamanho === 0) {
      return NextResponse.json(
        { error: "O arquivo não chegou ao armazenamento. Envie de novo." },
        { status: 400 },
      );
    }
    if (tamanho > MAX_BYTES) {
      await deleteObject(body.key).catch(() => null);
      return NextResponse.json({ error: "Arquivo muito grande (máximo 50 MB)" }, { status: 413 });
    }
    return registrar(admin, req, { key: body.key, filename, mime, tamanho }, body);
  }

  // -------- Fluxo 2: envio pelo servidor (pequeno) --------
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Envio inválido" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Arquivo ausente" }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "Arquivo vazio" }, { status: 400 });
  }
  if (file.size > MAX_SERVIDOR) {
    return NextResponse.json(
      { error: "Arquivo acima de 4 MB: use o envio direto." },
      { status: 413 },
    );
  }
  const mime = file.type || "application/octet-stream";
  if (!tipoPermitido(mime, file.name)) {
    return NextResponse.json({ error: "Tipo de arquivo não permitido." }, { status: 415 });
  }
  const key = `${PREFIXO_KEY_EMPRESA}${crypto.randomUUID()}-${sanitize(file.name)}`;
  try {
    await putObject(key, Buffer.from(await file.arrayBuffer()), mime);
  } catch (e) {
    const err = e as { name?: string; message?: string };
    console.error("[empresa/documentos] falha no upload R2:", `${err?.name || "Erro"}: ${err?.message || "sem mensagem"}`);
    return NextResponse.json(
      { error: "Falha ao enviar o arquivo. Tente novamente em instantes." },
      { status: 502 },
    );
  }
  const meta: Meta = {
    tipo: form.get("tipo"),
    titulo: form.get("titulo"),
    grupo: form.get("grupo"),
    validadeEm: form.get("validadeEm"),
    notas: form.get("notas"),
  };
  const res = await registrar(
    admin,
    req,
    { key, filename: file.name.slice(0, 200), mime, tamanho: file.size },
    meta,
  );
  // Se o registro falhou, não deixa arquivo órfão no bucket.
  if (!res.ok) await deleteObject(key).catch(() => null);
  return res;
}
