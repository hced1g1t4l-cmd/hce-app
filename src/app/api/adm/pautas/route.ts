import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdmin, logAdm } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/anti-bot";
import {
  normalizarTermo,
  SUGESTOES_INICIAIS,
  temaValido,
} from "@/lib/pautas";

// Criacao de termos do Radar de pautas (BAC_146). Protegido pelo login do /adm.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const termoSchema = z
  .string()
  .trim()
  .min(2, "Digite o termo de busca.")
  .max(80, "Termo muito longo (máx. 80 caracteres).")
  .refine((v) => !v.includes(","), "O termo não pode ter vírgula.");

const schema = z.union([
  z.object({ sugestoes: z.literal(true) }),
  z.object({
    termo: termoSchema,
    tema: z.string().refine(temaValido, "Tema inválido."),
  }),
]);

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

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Dados inválidos.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent");

  // Lista inicial: so cria o que ainda nao existe (idempotente).
  if ("sugestoes" in parsed.data) {
    const r = await prisma.pautaTermo.createMany({
      data: SUGESTOES_INICIAIS.map((s) => ({
        termo: s.termo,
        termoNorm: normalizarTermo(s.termo),
        tema: s.tema,
        criadoPorNome: admin.nome,
      })),
      skipDuplicates: true,
    });
    await logAdm({
      adminId: admin.id,
      adminLogin: admin.login,
      acao: "pautas.sugestoes",
      detalhe: `${r.count} termo(s) da lista inicial`,
      ip,
      userAgent,
    });
    return NextResponse.json({ ok: true, criados: r.count });
  }

  const { termo, tema } = parsed.data;
  const termoNorm = normalizarTermo(termo);
  const existente = await prisma.pautaTermo.findUnique({
    where: { termoNorm },
    select: { termo: true },
  });
  if (existente) {
    return NextResponse.json(
      { error: `"${existente.termo}" já está no radar.` },
      { status: 409 },
    );
  }

  const item = await prisma.pautaTermo.create({
    data: { termo, termoNorm, tema, criadoPorNome: admin.nome },
    select: { id: true },
  });
  await logAdm({
    adminId: admin.id,
    adminLogin: admin.login,
    acao: "pautas.criar",
    detalhe: `Termo "${termo}" (${tema})`,
    ip,
    userAgent,
  });
  return NextResponse.json({ ok: true, id: item.id });
}
