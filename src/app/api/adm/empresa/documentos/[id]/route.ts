import { NextResponse } from "next/server";
import { getAdmin, logAdm } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/anti-bot";
import { deleteObject, r2Configured, signedGetUrl } from "@/lib/storage";

// BAC_163 — abre ou remove UMA versão de documento
// da empresa. Só admin logado; nada aqui é público.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function guarda() {
  const admin = await getAdmin();
  if (!admin) {
    return { erro: NextResponse.json({ error: "Não autorizado" }, { status: 401 }) };
  }
  if (admin.precisaTrocarSenha) {
    return {
      erro: NextResponse.json(
        { error: "Troque a sua senha antes de continuar." },
        { status: 403 },
      ),
    };
  }
  return { admin };
}

// GET: redireciona para uma URL assinada de vida curta. ?baixar=1 força "salvar como".
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await guarda();
  if (!g.admin) return g.erro;
  if (!r2Configured()) {
    return NextResponse.json({ error: "Armazenamento indisponível" }, { status: 503 });
  }
  const { id } = await params;
  const doc = await prisma.empresaDocumento.findUnique({ where: { id } });
  if (!doc) {
    return NextResponse.json({ error: "Documento não encontrado" }, { status: 404 });
  }
  const baixar = new URL(req.url).searchParams.get("baixar") === "1";
  const url = await signedGetUrl(doc.key, {
    expiresIn: 120,
    downloadName: baixar ? doc.filename : undefined,
  });
  await logAdm({
    adminId: g.admin.id,
    adminLogin: g.admin.login,
    acao: "empresa.documento.abrir",
    detalhe: `${doc.titulo} · versão ${doc.versao}`,
    ip: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await guarda();
  if (!g.admin) return g.erro;
  const { id } = await params;
  const doc = await prisma.empresaDocumento.findUnique({ where: { id } });
  if (!doc) {
    return NextResponse.json({ error: "Documento não encontrado" }, { status: 404 });
  }
  if (r2Configured()) {
    try {
      await deleteObject(doc.key);
    } catch {
      return NextResponse.json(
        { error: "Não foi possível remover o arquivo do armazenamento. Tente de novo." },
        { status: 502 },
      );
    }
  }
  await prisma.empresaDocumento.delete({ where: { id } }).catch(() => null);
  await logAdm({
    adminId: g.admin.id,
    adminLogin: g.admin.login,
    acao: "empresa.documento.remover",
    detalhe: `${doc.titulo} · versão ${doc.versao}`,
    ip: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });
  return NextResponse.json({ ok: true });
}
