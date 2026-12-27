import { NextResponse } from "next/server";
import { exigirUsuario, erro } from "@/lib/api";
import { consultarCotacao, MarketError, tickerSchema } from "@/lib/brapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { user } = await exigirUsuario();
  if (!user) return erro("Faça login.", 401);
  const parsed = tickerSchema.safeParse(new URL(request.url).searchParams.get("symbol"));
  if (!parsed.success) return erro("Informe um ticker válido.", 400);
  try {
    const quote = await consultarCotacao(parsed.data, process.env.BRAPI_API_KEY ?? "");
    return NextResponse.json(quote, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof MarketError) return erro(e.message, e.status);
    return erro("Falha na consulta de mercado.", 502);
  }
}
