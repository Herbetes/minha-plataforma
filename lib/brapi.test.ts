import { describe, expect, it, vi } from "vitest";
import { consultarCotacao } from "./brapi";

const payload = { requestedAt: "2026-12-27T14:03:10.912Z", results: [
  { requestedSymbol: "PETR4", symbol: "PETR4", changed: false, data: {
    currency: "BRL", regularMarketPrice: 41.04, regularMarketChangePercent: 0.59,
    regularMarketTime: "2026-12-23T21:00:00.000Z",
  } },
]};
describe("brapi", () => {
  it("normaliza resposta v2 e preserva ambas as datas", async () => {
    const f = vi.fn(async () => Response.json(payload));
    const q = await consultarCotacao("petr4", "test-only-key", f as typeof fetch);
    expect(q).toMatchObject({ symbol: "PETR4", price: 41.04, marketTime: payload.results[0].data.regularMarketTime, requestedAt: payload.requestedAt });
    expect(JSON.stringify(q)).not.toContain("test-only-key");
    expect(f).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ cache: "no-store", redirect: "error", headers: expect.objectContaining({ Authorization: "Bearer test-only-key" }) }));
  });
  it("rejeita entrada inválida ou chave ausente antes da rede", async () => {
    const f = vi.fn();
    await expect(consultarCotacao("https://evil", "x", f as typeof fetch)).rejects.toMatchObject({ status: 400 });
    await expect(consultarCotacao("PETR4", "", f as typeof fetch)).rejects.toMatchObject({ status: 503 });
    expect(f).not.toHaveBeenCalled();
  });
  it("trata limite e resposta malformada", async () => {
    const limited = vi.fn(async () => new Response(null, { status: 429 }));
    const malformed = vi.fn(async () => Response.json({ results: [] }));
    await expect(consultarCotacao("PETR4", "x", limited as typeof fetch)).rejects.toMatchObject({ status: 429 });
    await expect(consultarCotacao("PETR4", "x", malformed as typeof fetch)).rejects.toMatchObject({ status: 502 });
  });
});
