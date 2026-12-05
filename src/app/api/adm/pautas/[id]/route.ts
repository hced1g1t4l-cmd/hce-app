import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdmin, logAdm } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/anti-bot";
import {
  normalizarTermo,
  statusPautaValido,
  temaValido,
} from "@/lib/pautas";

// Edicao e exclusao de um termo do Radar de pautas (BAC_146).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const editSchema = z
  .object({
    termo: z
      .string()
      .trim()
      .min(2, "Digite o termo de busca.")
      .max(80, "Termo muito longo (máx. 80 caracteres).")
      .refine((v) => !v.includes(","), "O termo não pode ter vírgula.")
      .optional(),
    tema: z.string().refine(temaValido, "Tema inválido.").optional(),
    status: z.string().refine(statusPautaValido, "Status inválido.").optional(),
    notas: z.string().max(5000, "Anotação muito longa.").optional(),
    // "" ou null => desliga o artigo; id => liga.
    artigoId: z.string().max(40).nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Nada para atualizar.",
  });

async function adminValido() {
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

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, erro } = await adminValido();
  if (erro) return erro;
  const { id } = await params;
  const atual = await prisma.pautaTermo.findUnique({ where: { id } });
  if (!atual) {
    return NextResponse.json({ error: "Termo não encontrado." }, { status: 404 });
  }

  const parsed = editSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Dados inválidos.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const { termo, tema, status, notas, artigoId } = parsed.data;

  let termoNorm: string | undefined;
  if (termo !== undefined) {
    termoNorm = normalizarTermo(termo);
    const outro = await prisma.pautaTermo.findUnique({
      where: { termoNorm },
      select: { id: true, termo: true },
    });
    if (outro && outro.id !== id) {
      return NextResponse.json(
        { error: `"${outro.termo}" já está no radar.` },
        { status: 409 },
      );
    }
  }

  let artigo: string | null | undefined;
  if (artigoId !== undefined) {
    artigo = artigoId || null;
    if (artigo) {
      const existe = await prisma.artigo.findUnique({
        where: { id: artigo },
        select: { id: true },
      });
      if (!existe) {
        return NextResponse.json({ error: "Artigo não encontrado." }, { status: 404 });
      }
    }
  }

  await prisma.pautaTermo.update({
    where: { id },
    data: {
      ...(termo !== undefined ? { termo, termoNorm } : {}),
      ...(tema !== undefined ? { tema } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(notas !== undefined ? { notas: notas.trim() || null } : {}),
      ...(artigo !== undefined ? { artigoId: artigo } : {}),
      // Ligar um artigo implica que a pauta foi publicada.
      ...(artigo && status === undefined ? { status: "publicado" } : {}),
    },
  });
  await logAdm({
    adminId: admin.id,
    adminLogin: admin.login,
    acao: "pautas.editar",
    detalhe: `Termo "${termo ?? atual.termo}"`,
    ip: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, erro } = await adminValido();
  if (erro) return erro;
  const { id } = await params;
  const atual = await prisma.pautaTermo.findUnique({
    where: { id },
    select: { termo: true },
  });
  if (!atual) {
    return NextResponse.json({ error: "Termo não encontrado." }, { status: 404 });
  }
  await prisma.pautaTermo.delete({ where: { id } });
  await logAdm({
    adminId: admin.id,
    adminLogin: admin.login,
    acao: "pautas.excluir",
    detalhe: `Termo "${atual.termo}"`,
    ip: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });
  return NextResponse.json({ ok: true });
}
