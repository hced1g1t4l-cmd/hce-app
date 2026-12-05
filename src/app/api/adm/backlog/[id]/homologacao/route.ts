import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdmin, logAdm } from "@/lib/adm";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/anti-bot";
import {
  caminhoValido,
  codigoBacklog,
  ramoPadrao,
  ramoValido,
  statusInfo,
  type EventoTipo,
  type HomologacaoAcao,
} from "@/lib/backlog";
import {
  compararRamo,
  configGithub,
  mergearRamo,
  removerRamo,
} from "@/lib/github-hml";

// Fluxo de homologacao de um item do backlog:
//
//  em_andamento / em_ajustes --liberar--> em_homologacao
//  em_homologacao --homologar--> homologado --(merge em main)--> concluido
//  em_homologacao --reprovar(motivo)--> nao_homologado
//  nao_homologado --editar_motivo--> (mesmo status)
//  nao_homologado / homologado --iniciar_ajustes--> em_ajustes
//  homologado --publicar--> tenta o merge de novo
//  definir_caminho: troca a pagina que o link de homologacao abre
//
// Toda transicao usa updateMany com o status esperado: clique duplo ou duas
// abas nao fazem a mesma transicao (nem o merge) duas vezes.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ACOES: HomologacaoAcao[] = [
  "liberar",
  "homologar",
  "reprovar",
  "editar_motivo",
  "iniciar_ajustes",
  "publicar",
  "definir_caminho",
];

const motivoSchema = z
  .string()
  .trim()
  .min(5, "Descreva o motivo (mínimo 5 caracteres).")
  .max(5000, "Motivo muito longo (máx. 5000 caracteres).");

function erro(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getAdmin();
  if (!admin) return erro("Não autorizado", 401);
  if (admin.precisaTrocarSenha) {
    return erro("Troque a sua senha antes de continuar.", 403);
  }

  const { id } = await params;
  const item = await prisma.backlogItem.findUnique({ where: { id } });
  if (!item) return erro("Item não encontrado", 404);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const acao = body.acao as HomologacaoAcao | undefined;
  if (!acao || !ACOES.includes(acao)) return erro("Ação inválida.");

  const num =
    (await prisma.backlogItem.count({
      where: { createdAt: { lt: item.createdAt } },
    })) + 1;
  const codigo = codigoBacklog(num);
  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent");

  const evento = (
    tipo: EventoTipo,
    ciclo: number,
    extra: { motivo?: string | null; detalhe?: string | null } = {},
  ) =>
    prisma.backlogEvento.create({
      data: {
        itemId: id,
        tipo,
        ciclo,
        motivo: extra.motivo ?? null,
        detalhe: extra.detalhe ?? null,
        autorNome: admin.nome,
      },
    });

  const log = (detalhe: string) =>
    logAdm({
      adminId: admin.id,
      adminLogin: admin.login,
      acao: `backlog.hml.${acao}`,
      detalhe: `${codigo} · ${detalhe}`,
      ip,
      userAgent,
    });

  // ---------------------------------------------------------------- liberar
  if (acao === "liberar") {
    if (item.status !== "em_andamento" && item.status !== "em_ajustes") {
      return erro(
        `O item já está "${statusInfo(item.status).label}". Só dá para liberar para homologação um item em andamento ou em ajustes. A lista foi atualizada.`,
        409,
      );
    }
    const ramo =
      typeof body.ramo === "string" && body.ramo.trim()
        ? body.ramo.trim()
        : (item.ramoHml ?? ramoPadrao(num));
    if (!ramoValido(ramo)) {
      return erro("Ramo inválido. Use o formato hml/bac-NNN.");
    }
    const caminho =
      typeof body.caminho === "string" && body.caminho.trim()
        ? body.caminho.trim()
        : item.caminhoHml;
    if (caminho && !caminhoValido(caminho)) {
      return erro("Página inválida. Use um caminho do site, ex.: /adm/pautas.");
    }

    // O ramo precisa existir e ter commits a mais que main: sem isso o
    // ambiente seria uma copia da producao sem ajuste nenhum. Sem como
    // verificar (token ausente, GitHub fora), a liberacao e recusada.
    const cmp = await compararRamo(ramo);
    if (!cmp.ok) return erro(cmp.mensagem, cmp.motivo === "erro" ? 502 : 409);
    if (cmp.aFrente === 0) {
      return erro(
        `O ramo ${ramo} não tem nenhuma alteração em relação a ${configGithub().base}. Não há o que homologar.`,
        409,
      );
    }

    const ciclo = item.cicloHml + 1;
    const r = await prisma.backlogItem.updateMany({
      where: { id, status: item.status },
      data: {
        status: "em_homologacao",
        ramoHml: ramo,
        cicloHml: ciclo,
        caminhoHml: caminho ?? null,
      },
    });
    if (r.count === 0) return erro("O item mudou de status. Atualize a página.", 409);
    await evento("liberado_homologacao", ciclo, {
      detalhe: `Ramo ${ramo}${caminho ? ` · página ${caminho}` : ""}`,
    });
    await log(`ciclo ${ciclo}, ramo ${ramo}`);
    return NextResponse.json({ ok: true });
  }

  // -------------------------------------------------------- definir_caminho
  if (acao === "definir_caminho") {
    const bruto = typeof body.caminho === "string" ? body.caminho.trim() : "";
    if (bruto && !caminhoValido(bruto)) {
      return erro("Página inválida. Use um caminho do site, ex.: /adm/pautas.");
    }
    await prisma.backlogItem.update({
      where: { id },
      data: { caminhoHml: bruto || null },
    });
    await log(`página ${bruto || "(home)"}`);
    return NextResponse.json({ ok: true });
  }

  // --------------------------------------------------------------- reprovar
  if (acao === "reprovar") {
    if (item.status !== "em_homologacao") {
      return erro("O item não está em homologação.", 409);
    }
    const m = motivoSchema.safeParse(body.motivo);
    if (!m.success) return erro(m.error.issues[0]?.message ?? "Motivo inválido.");

    const r = await prisma.backlogItem.updateMany({
      where: { id, status: "em_homologacao" },
      data: { status: "nao_homologado" },
    });
    if (r.count === 0) return erro("O item mudou de status. Atualize a página.", 409);
    await evento("nao_homologado", item.cicloHml, { motivo: m.data });
    await log(`ciclo ${item.cicloHml}`);
    return NextResponse.json({ ok: true });
  }

  // ---------------------------------------------------------- editar_motivo
  if (acao === "editar_motivo") {
    if (item.status !== "nao_homologado") {
      return erro("Só dá para editar o motivo enquanto o item está não homologado.", 409);
    }
    const m = motivoSchema.safeParse(body.motivo);
    if (!m.success) return erro(m.error.issues[0]?.message ?? "Motivo inválido.");

    const ultimo = await prisma.backlogEvento.findFirst({
      where: { itemId: id, tipo: "nao_homologado", ciclo: item.cicloHml },
      orderBy: { createdAt: "desc" },
    });
    if (!ultimo) return erro("Registro de reprovação não encontrado.", 404);
    // Preserva a trilha: o texto anterior fica no historico como evento.
    await prisma.backlogEvento.create({
      data: {
        itemId: id,
        tipo: "motivo_editado",
        ciclo: item.cicloHml,
        detalhe: `Texto anterior: ${ultimo.motivo ?? ""}`.slice(0, 5000),
        autorNome: admin.nome,
      },
    });
    await prisma.backlogEvento.update({
      where: { id: ultimo.id },
      data: { motivo: m.data },
    });
    await log(`ciclo ${item.cicloHml}`);
    return NextResponse.json({ ok: true });
  }

  // -------------------------------------------------------- iniciar_ajustes
  if (acao === "iniciar_ajustes") {
    if (item.status !== "nao_homologado" && item.status !== "homologado") {
      return erro("Só dá para iniciar ajustes em item não homologado.", 409);
    }
    const r = await prisma.backlogItem.updateMany({
      where: { id, status: item.status },
      data: { status: "em_ajustes" },
    });
    if (r.count === 0) return erro("O item mudou de status. Atualize a página.", 409);
    await evento("ajustes_iniciados", item.cicloHml);
    await log(`ciclo ${item.cicloHml}`);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------- homologar / publicar
  if (acao === "homologar" || acao === "publicar") {
    const esperado = acao === "homologar" ? "em_homologacao" : "homologado";
    if (item.status !== esperado) {
      return erro(
        acao === "homologar"
          ? "O item não está em homologação."
          : "O item não está aguardando publicação.",
        409,
      );
    }
    const ramo = item.ramoHml;
    if (!ramo || !ramoValido(ramo)) {
      return erro("Item sem ramo de homologação. Libere-o para homologação de novo.");
    }

    // 1) Marca "homologado" de forma atomica (so um clique vence).
    if (acao === "homologar") {
      const r = await prisma.backlogItem.updateMany({
        where: { id, status: "em_homologacao" },
        data: { status: "homologado" },
      });
      if (r.count === 0) return erro("O item mudou de status. Atualize a página.", 409);
      await evento("homologado", item.cicloHml, { detalhe: `Ramo ${ramo}` });
      await log(`aceito, ciclo ${item.cicloHml}`);
    }

    // 2) Merge em main (a Vercel publica em producao).
    const m = await mergearRamo(
      ramo,
      `Homologado: ${codigo} · ${item.titulo}`,
    );
    if (!m.ok) {
      await evento("publicacao_falhou", item.cicloHml, { detalhe: m.mensagem });
      await log(`falha ao publicar: ${m.motivo}`);
      return NextResponse.json(
        {
          ok: false,
          aceito: true,
          error: m.mensagem,
        },
        { status: 502 },
      );
    }

    // 3) Conclui o item. updateMany evita sobrescrever se outro clique chegou antes.
    const agora = new Date();
    await prisma.backlogItem.updateMany({
      where: { id, status: "homologado" },
      data: {
        status: "concluido",
        concluidoEm: agora,
        concluidoPorNome: admin.nome,
      },
    });
    const sha = m.sha ? m.sha.slice(0, 7) : null;
    await evento("publicado", item.cicloHml, {
      detalhe: m.jaIncorporado
        ? `Ramo ${ramo} já estava em produção.`
        : `Merge ${sha ?? ""} de ${ramo} em ${configGithub().base}. A Vercel está publicando.`,
    });
    await log(`publicado ${sha ?? "(já incorporado)"}`);
    await removerRamo(ramo);
    return NextResponse.json({ ok: true, publicado: true });
  }

  return erro("Ação inválida.");
}
