import { describe, expect, it } from "vitest";
import {
  autorizarDiagnosticoDetalhado,
  avaliarAmbiente,
  montarHealthPayload,
  TODAS_AS_TABELAS,
} from "@/lib/diagnostico";

const ENV_COMPLETO = {
  ANTHROPIC_API_KEY: "sk-ant-api03-segredo-ficticio-para-teste-1234567890",
  ANTHROPIC_MODEL: "claude-opus-5",
  NEXT_PUBLIC_SUPABASE_URL: "https://projeto-exemplo.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anon.teste",
  SUPABASE_SERVICE_ROLE_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.service.teste",
  CRON_SECRET: "segredo-cron-aleatorio-muito-longo-2026",
  RESEND_API_KEY: "re_chave_ficticia_teste_1234567890",
  RADAR_REMETENTE: "Radar VH <radar@exemplo.org>",
  NEXT_PUBLIC_SITE_URL: "https://minha-plataforma.vercel.app",
};

describe("avaliarAmbiente (MP-05)", () => {
  it("retorna ok quando todas as variáveis de Portal, Supabase, Anthropic, Radar e Vercel são válidas", () => {
    const r = avaliarAmbiente(ENV_COMPLETO);
    expect(r.statusGeral).toBe("ok");
    expect(r.resumo.erro).toBe(0);
    expect(r.resumo.aviso).toBe(0);
    expect(r.servicos).toEqual({
      portal: "ok",
      anthropic: "ok",
      supabase: "ok",
      radar: "ok",
      vercel: "ok",
    });
  });

  it("retorna erro quando o ambiente está vazio ou com placeholders do .env.example", () => {
    const r = avaliarAmbiente({
      ANTHROPIC_API_KEY: "sk-ant-...",
      NEXT_PUBLIC_SUPABASE_URL: "https://xxxxxxxx.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJ...",
    });
    expect(r.statusGeral).toBe("erro");
    expect(r.servicos.anthropic).toBe("erro");
    expect(r.servicos.supabase).toBe("erro");
  });

  it("retorna degradado (HTTP 200) quando core está ok mas variáveis do Radar faltam", () => {
    const { httpStatus, body } = montarHealthPayload({
      ANTHROPIC_API_KEY: ENV_COMPLETO.ANTHROPIC_API_KEY,
      NEXT_PUBLIC_SUPABASE_URL: ENV_COMPLETO.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: ENV_COMPLETO.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });
    expect(httpStatus).toBe(200);
    expect(body.status).toBe("degradado");
    expect(body.servicos.anthropic).toBe("ok");
    expect(body.servicos.supabase).toBe("ok");
    expect(body.servicos.radar).toBe("aviso");
  });

  it("bloqueia com erro se uma chave de servidor vazar com prefixo NEXT_PUBLIC_", () => {
    const r = avaliarAmbiente({
      ...ENV_COMPLETO,
      NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "eyJ-vazou",
    });
    expect(r.statusGeral).toBe("erro");
    expect(r.servicos.portal).toBe("erro");
    expect(
      r.checagens.find((c) => c.id === "seguranca_next_public")?.status,
    ).toBe("erro");
  });

  it("omite checagens e tamanho de chaves na resposta pública de /api/health e inclui apenas no modo detalhado", () => {
    const publico = montarHealthPayload(ENV_COMPLETO);
    expect("checagens" in publico.body).toBe(false);
    expect("resumo" in publico.body).toBe(false);
    expect(JSON.stringify(publico.body)).not.toContain("caracteres");

    const detalhado = montarHealthPayload(ENV_COMPLETO, { detalhado: true });
    expect("checagens" in detalhado.body).toBe(true);
    expect("resumo" in detalhado.body).toBe(true);

    const serializado = JSON.stringify(detalhado.body);
    expect(serializado).not.toContain(ENV_COMPLETO.ANTHROPIC_API_KEY);
    expect(serializado).not.toContain(ENV_COMPLETO.SUPABASE_SERVICE_ROLE_KEY);
    expect(serializado).not.toContain(ENV_COMPLETO.CRON_SECRET);
    expect(serializado).not.toContain(ENV_COMPLETO.RESEND_API_KEY);
  });

  it("autoriza modo detalhado apenas com Bearer CRON_SECRET exato e não-placeholder", () => {
    expect(
      autorizarDiagnosticoDetalhado(
        `Bearer ${ENV_COMPLETO.CRON_SECRET}`,
        ENV_COMPLETO.CRON_SECRET,
      ),
    ).toBe(true);
    expect(
      autorizarDiagnosticoDetalhado("Bearer errado", ENV_COMPLETO.CRON_SECRET),
    ).toBe(false);
    expect(
      autorizarDiagnosticoDetalhado(null, ENV_COMPLETO.CRON_SECRET),
    ).toBe(false);
    expect(
      autorizarDiagnosticoDetalhado(
        "Bearer troque-por-algo-longo-e-aleatorio",
        "troque-por-algo-longo-e-aleatorio",
      ),
    ).toBe(false);
  });

  it("lista as 18 tabelas oficiais dos Projetos 0 a 3", () => {
    expect(TODAS_AS_TABELAS).toHaveLength(18);
    expect(TODAS_AS_TABELAS).toContain("conversations");
    expect(TODAS_AS_TABELAS).toContain("chunks");
    expect(TODAS_AS_TABELAS).toContain("reconciliations");
    expect(TODAS_AS_TABELAS).toContain("agent_runs");
    expect(TODAS_AS_TABELAS).toContain("radar_runs");
  });
});
