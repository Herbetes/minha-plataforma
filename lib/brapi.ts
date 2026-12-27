import { z } from "zod";

export const tickerSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,12}$/);
const finite = z.number().finite();
const envelope = z.object({
  requestedAt: z.string().datetime({ offset: true }),
  results: z.array(z.object({
    requestedSymbol: z.string(), symbol: z.string(), changed: z.boolean(),
    data: z.object({
      currency: z.string(), regularMarketPrice: finite.nonnegative(),
      regularMarketTime: z.string().datetime({ offset: true }),
      regularMarketChangePercent: finite.nullish(),
    }),
  })),
});
export class MarketError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function consultarCotacao(symbol: string, apiKey: string, fetcher: typeof fetch = fetch) {
  const parsed = tickerSchema.safeParse(symbol);
  if (!parsed.success) throw new MarketError(400, "Ticker inválido.");
  if (!apiKey.trim()) throw new MarketError(503, "BRAPI_API_KEY ainda não configurada no servidor.");
  const url = new URL("https://brapi.dev/api/v2/stocks/quote");
  url.searchParams.set("symbols", parsed.data);
  let res: Response;
  try {
    res = await fetcher(url, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
  } catch { throw new MarketError(502, "A brapi não respondeu. Tente novamente."); }
  if (res.status === 429) throw new MarketError(429, "Limite de consultas atingido. Aguarde e confira seu plano.");
  if (res.status === 401 || res.status === 403) throw new MarketError(503, "Credencial ou plano brapi não autorizado.");
  if (!res.ok) throw new MarketError(502, "Não foi possível obter a cotação da brapi.");
  const body = envelope.safeParse(await res.json().catch(() => null));
  if (!body.success) throw new MarketError(502, "Resposta da brapi fora do formato esperado.");
  const quote = body.data.results.find(q => q.requestedSymbol === parsed.data);
  if (!quote) throw new MarketError(404, "Cotação não encontrada.");
  return {
    source: "brapi.dev", requestedAt: body.data.requestedAt,
    requestedSymbol: parsed.data, symbol: quote.symbol, changed: quote.changed,
    currency: quote.data.currency, price: quote.data.regularMarketPrice,
    changePercent: quote.data.regularMarketChangePercent ?? null,
    marketTime: quote.data.regularMarketTime,
  };
}
