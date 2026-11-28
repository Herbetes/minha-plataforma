/**
 * Motor puro de diagnóstico de ambiente e saúde da plataforma (MP-05).
 *
 * Regras permanentes:
 * 1. NUNCA inclui valores de segredos na saída — apenas presença, formato e status.
 * 2. Toda função recebe o mapa de variáveis por parâmetro para ser 100% testável
 *    em unidade (Vitest) sem depender de `.env.local` nem de rede.
 */

export type NivelStatus = "ok" | "aviso" | "erro";

export interface ChecagemItem {
  id: string;
  servico: "portal" | "anthropic" | "supabase" | "radar" | "vercel";
  titulo: string;
  status: NivelStatus;
  detalhe: string;
  correcao?: string;
}

export interface RelatorioAmbiente {
  statusGeral: "ok" | "degradado" | "erro";
  checagens: ChecagemItem[];
  servicos: {
    portal: NivelStatus;
    anthropic: NivelStatus;
    supabase: NivelStatus;
    radar: NivelStatus;
    vercel: NivelStatus;
  };
  resumo: {
    ok: number;
    aviso: number;
    erro: number;
  };
}

/** Tabelas oficiais dos Projetos 0–3 (fonte: supabase/schema-completo.sql). */
export const TABELAS_POR_MODULO = {
  portal: ["conversations", "messages"],
  cofre: ["documents", "chunks", "folders"],
  vh: [
    "accounts",
    "partners",
    "contracts",
    "statements",
    "transactions",
    "reconciliations",
    "agent_runs",
    "agent_steps",
    "closings",
    "closing_files",
    "expenses",
  ],
  radar: ["radar_prefs", "radar_runs"],
} as const;

export const TODAS_AS_TABELAS: readonly string[] = [
  ...TABELAS_POR_MODULO.portal,
  ...TABELAS_POR_MODULO.cofre,
  ...TABELAS_POR_MODULO.vh,
  ...TABELAS_POR_MODULO.radar,
];

function parecePlaceholder(valor: string | undefined): boolean {
  if (!valor) return true;
  const limpo = valor.trim();
  if (!limpo) return true;
  return (
    limpo.includes("...") ||
    limpo.startsWith("xxxx") ||
    limpo.includes("xxxxxxxx") ||
    limpo.includes("troque-por-") ||
    limpo.includes("seudominio.com")
  );
}

function piorNivel(niveis: NivelStatus[]): NivelStatus {
  if (niveis.includes("erro")) return "erro";
  if (niveis.includes("aviso")) return "aviso";
  return "ok";
}

function urlValida(valor: string): boolean {
  try {
    const parsed = new URL(valor);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Avalia todas as variáveis de ambiente do portal sem nunca expor valores.
 */
export function avaliarAmbiente(
  env: Record<string, string | undefined>,
): RelatorioAmbiente {
  const checagens: ChecagemItem[] = [];

  // --- Trava anti-vazamento: chaves de servidor nunca podem ter prefixo NEXT_PUBLIC_
  const vazadas = [
    "NEXT_PUBLIC_ANTHROPIC_API_KEY",
    "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_RESEND_API_KEY",
    "NEXT_PUBLIC_CRON_SECRET",
  ].filter((k) => Boolean(env[k]?.trim()));

  if (vazadas.length > 0) {
    checagens.push({
      id: "seguranca_next_public",
      servico: "portal",
      titulo: "Vazamento de chave de servidor com prefixo NEXT_PUBLIC_",
      status: "erro",
      detalhe: `Variável(is) proibida(s) detectada(s): ${vazadas.join(", ")}.`,
      correcao:
        "Remova o prefixo NEXT_PUBLIC_, revogue a(s) chave(s) exposta(s) e gere novas credenciais.",
    });
  } else {
    checagens.push({
      id: "seguranca_next_public",
      servico: "portal",
      titulo: "Isolamento de segredos do servidor",
      status: "ok",
      detalhe: "Nenhuma chave sensível com prefixo NEXT_PUBLIC_ detectada.",
    });
  }

  // --- Anthropic (Core)
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  if (parecePlaceholder(anthropicKey)) {
    checagens.push({
      id: "anthropic_api_key",
      servico: "anthropic",
      titulo: "ANTHROPIC_API_KEY",
      status: "erro",
      detalhe: "Ausente ou ainda com valor de exemplo.",
      correcao: "Configure em console.anthropic.com -> API Keys.",
    });
  } else if (!anthropicKey!.startsWith("sk-ant-")) {
    checagens.push({
      id: "anthropic_api_key",
      servico: "anthropic",
      titulo: "ANTHROPIC_API_KEY",
      status: "aviso",
      detalhe: `Definida (${anthropicKey!.length} caracteres), mas sem prefixo esperado sk-ant-.`,
      correcao: "Confirme se a chave é da Anthropic Console.",
    });
  } else {
    checagens.push({
      id: "anthropic_api_key",
      servico: "anthropic",
      titulo: "ANTHROPIC_API_KEY",
      status: "ok",
      detalhe: `Configurada (${anthropicKey!.length} caracteres).`,
    });
  }

  const modelo = env.ANTHROPIC_MODEL?.trim() || "claude-opus-5";
  checagens.push({
    id: "anthropic_model",
    servico: "anthropic",
    titulo: "ANTHROPIC_MODEL",
    status: "ok",
    detalhe: env.ANTHROPIC_MODEL?.trim() ? modelo : `${modelo} (padrão)`,
  });

  // --- Supabase (Core)
  const supaUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (parecePlaceholder(supaUrl)) {
    checagens.push({
      id: "supabase_url",
      servico: "supabase",
      titulo: "NEXT_PUBLIC_SUPABASE_URL",
      status: "erro",
      detalhe: "Ausente ou ainda com valor de exemplo.",
      correcao: "Configure em Supabase -> Project Settings -> API -> Project URL.",
    });
  } else if (!urlValida(supaUrl!) || !supaUrl!.includes(".supabase.co")) {
    checagens.push({
      id: "supabase_url",
      servico: "supabase",
      titulo: "NEXT_PUBLIC_SUPABASE_URL",
      status: "erro",
      detalhe: "Formato de URL inválido para projeto Supabase.",
      correcao: "Use o formato https://<ref>.supabase.co.",
    });
  } else {
    checagens.push({
      id: "supabase_url",
      servico: "supabase",
      titulo: "NEXT_PUBLIC_SUPABASE_URL",
      status: "ok",
      detalhe: "URL Supabase válida configurada.",
    });
  }

  const supaAnon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (parecePlaceholder(supaAnon)) {
    checagens.push({
      id: "supabase_anon_key",
      servico: "supabase",
      titulo: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      status: "erro",
      detalhe: "Ausente ou ainda com valor de exemplo.",
      correcao: "Configure em Supabase -> Project Settings -> API -> anon public.",
    });
  } else {
    checagens.push({
      id: "supabase_anon_key",
      servico: "supabase",
      titulo: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      status: "ok",
      detalhe: `Configurada (${supaAnon!.length} caracteres).`,
    });
  }

  // --- Radar / Projeto 3 (Aviso se ausente — não derruba Portal/Cofre/VH)
  const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (parecePlaceholder(serviceRole)) {
    checagens.push({
      id: "supabase_service_role",
      servico: "radar",
      titulo: "SUPABASE_SERVICE_ROLE_KEY",
      status: "aviso",
      detalhe: "Não configurada (necessária para o cron semanal do Radar).",
      correcao: "Configure em Vercel -> Environment Variables (somente servidor).",
    });
  } else {
    checagens.push({
      id: "supabase_service_role",
      servico: "radar",
      titulo: "SUPABASE_SERVICE_ROLE_KEY",
      status: "ok",
      detalhe: `Configurada (${serviceRole!.length} caracteres).`,
    });
  }

  const cronSecret = env.CRON_SECRET?.trim();
  if (parecePlaceholder(cronSecret)) {
    checagens.push({
      id: "cron_secret",
      servico: "radar",
      titulo: "CRON_SECRET",
      status: "aviso",
      detalhe: "Ausente ou com valor de exemplo (protege /api/radar/executar).",
      correcao: "Gere um segredo aleatório com pelo menos 24 caracteres.",
    });
  } else if (cronSecret!.length < 16) {
    checagens.push({
      id: "cron_secret",
      servico: "radar",
      titulo: "CRON_SECRET",
      status: "aviso",
      detalhe: `Definido, mas curto (${cronSecret!.length} caracteres; recomendado >= 24).`,
      correcao: "Troque por um segredo aleatório mais longo.",
    });
  } else {
    checagens.push({
      id: "cron_secret",
      servico: "radar",
      titulo: "CRON_SECRET",
      status: "ok",
      detalhe: `Configurado (${cronSecret!.length} caracteres).`,
    });
  }

  const resendKey = env.RESEND_API_KEY?.trim();
  if (parecePlaceholder(resendKey)) {
    checagens.push({
      id: "resend_api_key",
      servico: "radar",
      titulo: "RESEND_API_KEY",
      status: "aviso",
      detalhe: "Ausente ou com valor de exemplo (envio de e-mail do Radar inativo).",
      correcao: "Crie uma chave em resend.com -> API Keys.",
    });
  } else if (!resendKey!.startsWith("re_")) {
    checagens.push({
      id: "resend_api_key",
      servico: "radar",
      titulo: "RESEND_API_KEY",
      status: "aviso",
      detalhe: "Definida, mas sem prefixo esperado re_.",
      correcao: "Confirme a API key no painel do Resend.",
    });
  } else {
    checagens.push({
      id: "resend_api_key",
      servico: "radar",
      titulo: "RESEND_API_KEY",
      status: "ok",
      detalhe: `Configurada (${resendKey!.length} caracteres).`,
    });
  }

  const remetente = env.RADAR_REMETENTE?.trim();
  if (parecePlaceholder(remetente)) {
    checagens.push({
      id: "radar_remetente",
      servico: "radar",
      titulo: "RADAR_REMETENTE",
      status: "aviso",
      detalhe: "Não definido ou usando domínio de exemplo (cairá no remetente sandbox).",
      correcao: "Defina um remetente de domínio verificado no Resend.",
    });
  } else {
    checagens.push({
      id: "radar_remetente",
      servico: "radar",
      titulo: "RADAR_REMETENTE",
      status: "ok",
      detalhe: "Remetente configurado.",
    });
  }

  // --- Vercel / URL pública
  const siteExplicito = env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercelProd = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (siteExplicito && !urlValida(siteExplicito)) {
    checagens.push({
      id: "site_url",
      servico: "vercel",
      titulo: "NEXT_PUBLIC_SITE_URL",
      status: "aviso",
      detalhe: "Definida sem esquema http(s):// válido.",
      correcao: "Use URL completa com https:// (ex.: https://meu-portal.vercel.app).",
    });
  } else if (siteExplicito || vercelProd) {
    checagens.push({
      id: "site_url",
      servico: "vercel",
      titulo: "URL pública da plataforma",
      status: "ok",
      detalhe: siteExplicito ? "NEXT_PUBLIC_SITE_URL configurada." : "Injetada pela Vercel.",
    });
  } else {
    checagens.push({
      id: "site_url",
      servico: "vercel",
      titulo: "URL pública da plataforma",
      status: "aviso",
      detalhe: "Usando fallback http://localhost:3000 (ambiente local).",
      correcao: "Em produção, a Vercel injeta automaticamente; opcionalmente defina NEXT_PUBLIC_SITE_URL.",
    });
  }

  const porServico = (s: ChecagemItem["servico"]) =>
    piorNivel(checagens.filter((c) => c.servico === s).map((c) => c.status));

  const servicos = {
    portal: porServico("portal"),
    anthropic: porServico("anthropic"),
    supabase: porServico("supabase"),
    radar: porServico("radar"),
    vercel: porServico("vercel"),
  };

  const resumo = {
    ok: checagens.filter((c) => c.status === "ok").length,
    aviso: checagens.filter((c) => c.status === "aviso").length,
    erro: checagens.filter((c) => c.status === "erro").length,
  };

  const coreComErro =
    servicos.portal === "erro" ||
    servicos.anthropic === "erro" ||
    servicos.supabase === "erro";

  const statusGeral: RelatorioAmbiente["statusGeral"] = coreComErro
    ? "erro"
    : resumo.aviso > 0
      ? "degradado"
      : "ok";

  return { statusGeral, checagens, servicos, resumo };
}

/**
 * Compara o cabeçalho Authorization com `Bearer <CRON_SECRET>` sem vazar timing.
 */
export function autorizarDiagnosticoDetalhado(
  authHeader: string | null | undefined,
  cronSecret: string | undefined,
): boolean {
  const segredo = cronSecret?.trim();
  if (!authHeader || !segredo || parecePlaceholder(segredo)) return false;
  const esperado = `Bearer ${segredo}`;
  if (authHeader.length !== esperado.length) return false;
  let diff = 0;
  for (let i = 0; i < esperado.length; i++) {
    diff |= authHeader.charCodeAt(i) ^ esperado.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Monta o payload seguro da rota GET /api/health (zero segredos).
 *
 * Por padrão (`detalhado: false`), expõe apenas `status` e `servicos` para não
 * revelar detalhes de configuração (tamanho de chaves ou itens faltantes) a
 * chamadas públicas. Com `detalhado: true` (autenticado via `CRON_SECRET`),
 * inclui `resumo` e `checagens`.
 */
export function montarHealthPayload(
  env: Record<string, string | undefined>,
  opcoes: { detalhado?: boolean } = {},
) {
  const relatorio = avaliarAmbiente(env);
  const sha = env.VERCEL_GIT_COMMIT_SHA ?? null;
  const httpStatus = relatorio.statusGeral === "erro" ? 503 : 200;

  const base = {
    status: relatorio.statusGeral,
    timestamp: new Date().toISOString(),
    ambiente: env.VERCEL_ENV ?? "local",
    commit: sha ? sha.slice(0, 7) : "local",
    servicos: relatorio.servicos,
  };

  if (!opcoes.detalhado) {
    return { httpStatus, body: base };
  }

  return {
    httpStatus,
    body: {
      ...base,
      resumo: relatorio.resumo,
      checagens: relatorio.checagens.map(({ id, servico, status, detalhe }) => ({
        id,
        servico,
        status,
        detalhe,
      })),
    },
  };
}
