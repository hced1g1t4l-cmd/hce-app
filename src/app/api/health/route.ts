import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// Rota de saúde: confirma que o app está no ar e que fala com o banco (Neon).
// É o alvo do monitor de uptime externo (BAC_164, prevenção do INC_001).
//
// Contrato com o monitor (não mude sem atualizar docs/08-recomendacoes-tecnicas/monitor-uptime.md):
//   - tudo certo      -> HTTP 200 e corpo com `"db":"connected"`
//   - banco fora/lento -> HTTP 503 e `"db"` diferente de "connected"
//     ("disconnected" = erro de conexão; "timeout" = não respondeu a tempo)
// Resposta nunca vai para cache e não expõe host, credencial ou mensagem de erro.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Um banco travado não pode segurar a resposta até o limite da função: o
// monitor precisa de um "caiu" rápido. Cobre o despertar do Neon (alguns segundos).
const DB_TIMEOUT_MS = 8000;

const SEM_CACHE = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex",
};

async function pingBanco(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rejeita) => {
    timer = setTimeout(() => rejeita(new Error("timeout")), DB_TIMEOUT_MS);
  });
  try {
    await Promise.race([prisma.$queryRaw`SELECT 1`, limite]);
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const startedAt = Date.now();

  try {
    await pingBanco();

    return NextResponse.json(
      {
        status: "ok",
        db: "connected",
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { headers: SEM_CACHE },
    );
  } catch (error) {
    // Loga o detalhe no servidor (Vercel), mas NÃO expõe na resposta pública
    // para não vazar host/credenciais do banco em mensagens de erro.
    const demorou = error instanceof Error && error.message === "timeout";
    console.error(
      `[health] banco ${demorou ? "não respondeu a tempo" : "indisponível"}:`,
      error,
    );
    return NextResponse.json(
      {
        status: "error",
        db: demorou ? "timeout" : "disconnected",
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: SEM_CACHE },
    );
  }
}
