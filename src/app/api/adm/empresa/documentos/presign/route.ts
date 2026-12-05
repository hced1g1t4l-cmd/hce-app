import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/adm";
import { r2Configured, signedPutUrl } from "@/lib/storage";
import { MAX_BYTES, sanitize, tipoPermitido } from "@/lib/midia";
import { PREFIXO_KEY_EMPRESA } from "@/lib/empresa";

// BAC_163 — URL assinada para enviar um documento da empresa DIRETO ao R2
// (arquivos acima do limite da função serverless). Só admin logado.
// Fluxo: presign (aqui) -> PUT direto no R2 -> POST /api/adm/empresa/documentos.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

  const body = (await req.json().catch(() => null)) as {
    filename?: string;
    mime?: string;
    size?: number;
  } | null;
  const filename = (body?.filename || "").trim();
  const mime = (body?.mime || "application/octet-stream").trim();
  const size = Number(body?.size) || 0;

  if (!filename) {
    return NextResponse.json({ error: "Nome do arquivo ausente" }, { status: 400 });
  }
  if (!tipoPermitido(mime, filename)) {
    return NextResponse.json(
      { error: "Tipo de arquivo não permitido. Envie PDF, imagem ou documento (SVG/HTML não)." },
      { status: 415 },
    );
  }
  if (size <= 0) {
    return NextResponse.json({ error: "Arquivo vazio" }, { status: 400 });
  }
  if (size > MAX_BYTES) {
    return NextResponse.json({ error: "Arquivo muito grande (máximo 50 MB)" }, { status: 413 });
  }

  const key = `${PREFIXO_KEY_EMPRESA}${crypto.randomUUID()}-${sanitize(filename)}`;
  try {
    const url = await signedPutUrl(key, mime);
    return NextResponse.json({ url, key, mime });
  } catch (e) {
    const err = e as { name?: string; message?: string };
    console.error("[empresa/presign] falha ao assinar URL:", `${err?.name || "Erro"}: ${err?.message || "desconhecido"}`);
    return NextResponse.json(
      { error: "Não foi possível preparar o envio. Tente novamente em instantes." },
      { status: 502 },
    );
  }
}
