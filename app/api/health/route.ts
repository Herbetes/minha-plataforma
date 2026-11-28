import { NextResponse } from "next/server";
import {
  autorizarDiagnosticoDetalhado,
  montarHealthPayload,
} from "@/lib/diagnostico";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Rota de saúde do portal (MP-05).
 *
 * - Chamada pública: devolve apenas `status`, `ambiente`, `commit` e `servicos`
 *   (sem expor tamanho de chaves nem detalhes de configuração).
 * - Chamada autenticada (`Authorization: Bearer <CRON_SECRET>`): inclui também
 *   `resumo` e `checagens` detalhadas, ainda sem jamais expor valores de segredos.
 */
export async function GET(request: Request) {
  const detalhado = autorizarDiagnosticoDetalhado(
    request.headers.get("authorization"),
    process.env.CRON_SECRET,
  );

  const { httpStatus, body } = montarHealthPayload(
    {
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
      ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      CRON_SECRET: process.env.CRON_SECRET,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      RADAR_REMETENTE: process.env.RADAR_REMETENTE,
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
      VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
      VERCEL_ENV: process.env.VERCEL_ENV,
      VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
      NEXT_PUBLIC_ANTHROPIC_API_KEY: process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY,
      NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY:
        process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY,
      NEXT_PUBLIC_RESEND_API_KEY: process.env.NEXT_PUBLIC_RESEND_API_KEY,
      NEXT_PUBLIC_CRON_SECRET: process.env.NEXT_PUBLIC_CRON_SECRET,
    },
    { detalhado },
  );

  return NextResponse.json(body, { status: httpStatus });
}
