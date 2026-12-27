"use client";

import { useState } from "react";

export default function PainelMercado() {
  const [ticker, setTicker] = useState("PETR4");
  const [quote, setQuote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function consultar() {
    setBusy(true); setError(""); setQuote("");
    try {
      const response = await fetch("/api/mercado?symbol=" + encodeURIComponent(ticker), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Falha na consulta.");
      setQuote(JSON.stringify(data, null, 2));
    } catch (e) { setError(e instanceof Error ? e.message : "Falha na consulta."); }
    finally { setBusy(false); }
  }
  function baixar() {
    const url = URL.createObjectURL(new Blob([quote], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "cotacao-brapi.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="mt-8 rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Mercado financeiro</h2>
      <p className="mt-1 text-sm text-marca-700/75">Cotações brapi sob demanda. Confira a data de mercado antes de usar os dados.</p>
      <form className="mt-4 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void consultar(); }}>
        <input aria-label="Ticker" className="min-w-0 flex-1 rounded border px-3 py-2" value={ticker} onChange={e => setTicker(e.target.value.toUpperCase())} maxLength={12} required />
        <button type="submit" disabled={busy} className="rounded bg-marca-900 px-4 py-2 text-white disabled:opacity-50">{busy ? "Consultando…" : "Consultar"}</button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {quote && <div className="mt-4 space-y-2">
        <label htmlFor="brapi-json" className="text-sm">Dados para exportar ou enviar ao ChatGPT</label>
        <textarea id="brapi-json" readOnly value={quote} rows={12} className="w-full rounded border p-2 font-mono text-xs" />
        <button type="button" onClick={baixar} className="rounded border px-4 py-2 text-sm">Baixar JSON</button>
      </div>}
    </section>
  );
}
