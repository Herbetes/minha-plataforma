#!/usr/bin/env node
/**
 * Diagnóstico completo de ambiente e serviços — minha-plataforma (MP-05).
 *
 * Uso:
 *   npm run diagnostico                              # checagem completa (env + Anthropic + Supabase 18 tabelas/RLS + Resend + Vercel)
 *   npm run diagnostico -- --offline                 # valida apenas variáveis e vercel.json, sem chamadas de rede
 *   npm run diagnostico -- --json                    # saída estruturada em JSON (sem valores de segredos)
 *   npm run diagnostico -- --url https://app.vercel.app  # inclui smoke test em /api/health e /api/versao
 */

import { existsSync, readFileSync } from "node:fs";

const VERDE = "\x1b[32m";
const VERMELHO = "\x1b[31m";
const AMARELO = "\x1b[33m";
const CINZA = "\x1b[90m";
const FIM = "\x1b[0m";

const args = process.argv.slice(2);
const MODO_OFFLINE = args.includes("--offline");
const MODO_JSON = args.includes("--json");
const idxUrl = args.indexOf("--url");
const URL_ALVO = idxUrl !== -1 ? args[idxUrl + 1]?.replace(/\/+$/, "") : null;

const resultados = [];
let falhas = 0;
let avisos = 0;

function registrar(secao, status, titulo, detalhe, correcao) {
  resultados.push({
    secao,
    status,
    titulo,
    detalhe: detalhe ?? null,
    correcao: correcao ?? null,
  });
  if (status === "erro") falhas++;
  if (status === "aviso") avisos++;

  if (MODO_JSON) return;

  if (status === "ok") {
    console.log(
      `${VERDE}  OK${FIM}    ${titulo}${detalhe ? `\n        ${CINZA}${detalhe}${FIM}` : ""}`,
    );
  } else if (status === "aviso") {
    console.log(
      `${AMARELO}  AVISO${FIM} ${titulo}${detalhe ? `\n        ${CINZA}${detalhe}${FIM}` : ""}`,
    );
    if (correcao) console.log(`        ${AMARELO}-> ${correcao}${FIM}`);
  } else {
    console.log(`${VERMELHO}  FALHA${FIM} ${titulo}`);
    if (detalhe) console.log(`        ${CINZA}${detalhe}${FIM}`);
    if (correcao) console.log(`        ${AMARELO}-> ${correcao}${FIM}`);
  }
}

function tituloSecao(nome) {
  if (!MODO_JSON) console.log(`\n${nome}\n`);
}

function parecePlaceholder(valor) {
  if (!valor) return true;
  const limpo = valor.trim();
  return (
    !limpo ||
    limpo.includes("...") ||
    limpo.startsWith("xxxx") ||
    limpo.includes("xxxxxxxx") ||
    limpo.includes("troque-por-") ||
    limpo.includes("seudominio.com")
  );
}

/** Lê .env.local sem depender de biblioteca. */
function carregarEnv() {
  try {
    const texto = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
    for (const linha of texto.split("\n")) {
      const limpa = linha.trim();
      if (!limpa || limpa.startsWith("#")) continue;
      const igual = limpa.indexOf("=");
      if (igual === -1) continue;
      const chave = limpa.slice(0, igual).trim();
      const valor = limpa.slice(igual + 1).trim().replace(/^["']|["']$/g, "");
      if (!(chave in process.env)) process.env[chave] = valor;
    }
    return true;
  } catch {
    return false;
  }
}

const TABELAS_MODULOS = [
  ["Portal", ["conversations", "messages"]],
  ["Cofre", ["documents", "chunks", "folders"]],
  [
    "VH",
    [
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
  ],
  ["Radar", ["radar_prefs", "radar_runs"]],
];

if (!MODO_JSON) {
  console.log(
    `\nDiagnóstico do ambiente — minha-plataforma (MP-05)${MODO_OFFLINE ? " [OFFLINE]" : ""}\n`,
  );
}

// ---------------------------------------------------------------- 1. Variáveis
tituloSecao("1. Variáveis e isolamento de segredos");
const achouArquivo = carregarEnv();
if (!achouArquivo && !process.env.ANTHROPIC_API_KEY) {
  registrar(
    "env",
    "erro",
    "Arquivo .env.local não encontrado",
    "É dele que saem as credenciais para rodar na sua máquina.",
    "Rode: cp .env.example .env.local — e preencha as variáveis.",
  );
}

const VAZADAS = [
  "NEXT_PUBLIC_ANTHROPIC_API_KEY",
  "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_RESEND_API_KEY",
  "NEXT_PUBLIC_CRON_SECRET",
].filter((k) => Boolean(process.env[k]?.trim()));

if (VAZADAS.length > 0) {
  registrar(
    "env",
    "erro",
    "Chave de servidor exposta com prefixo NEXT_PUBLIC_",
    `Variável(is): ${VAZADAS.join(", ")}`,
    "Remova o prefixo NEXT_PUBLIC_ e revogue imediatamente a chave.",
  );
} else {
  registrar("env", "ok", "Nenhuma chave sensível com prefixo NEXT_PUBLIC_");
}

const OBRIGATORIAS = [
  ["ANTHROPIC_API_KEY", "console.anthropic.com -> API Keys"],
  ["NEXT_PUBLIC_SUPABASE_URL", "Supabase -> Project Settings -> API -> Project URL"],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "Supabase -> Project Settings -> API -> anon public"],
];

let faltandoCore = false;
for (const [nome, onde] of OBRIGATORIAS) {
  const valor = process.env[nome]?.trim();
  if (parecePlaceholder(valor)) {
    registrar("env", "erro", `${nome} ausente ou com valor de exemplo`, null, `Pegue em: ${onde}`);
    faltandoCore = true;
  } else {
    registrar("env", "ok", nome, `Configurada (${valor.length} caracteres)`);
  }
}

const modelo = process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5";
registrar(
  "env",
  "ok",
  "ANTHROPIC_MODEL",
  `${modelo}${process.env.ANTHROPIC_MODEL?.trim() ? "" : " (padrão)"}`,
);

const OPCIONAIS_RADAR = [
  ["SUPABASE_SERVICE_ROLE_KEY", "Supabase -> Project Settings -> API -> service_role (somente servidor)"],
  ["CRON_SECRET", "Gere uma senha aleatória >= 24 caracteres"],
  ["RESEND_API_KEY", "resend.com -> API Keys"],
  ["RADAR_REMETENTE", "Remetente de domínio verificado no Resend"],
];

for (const [nome, onde] of OPCIONAIS_RADAR) {
  const valor = process.env[nome]?.trim();
  if (parecePlaceholder(valor)) {
    registrar("radar", "aviso", `${nome} ausente ou com valor de exemplo`, "Necessária para o Radar semanal.", onde);
  } else {
    registrar("radar", "ok", nome, `Configurada (${valor.length} caracteres)`);
  }
}

// ---------------------------------------------------------------- 2. Vercel
tituloSecao("2. Configuração Vercel & Cron");
const vercelPath = new URL("../vercel.json", import.meta.url);
if (!existsSync(vercelPath)) {
  registrar("vercel", "erro", "vercel.json ausente", null, "Restaure vercel.json declarando framework nextjs e cron do Radar.");
} else {
  try {
    const vcfg = JSON.parse(readFileSync(vercelPath, "utf8"));
    if (vcfg.framework === "nextjs") {
      registrar("vercel", "ok", "vercel.json declara framework nextjs");
    } else {
      registrar("vercel", "erro", `vercel.json com framework "${vcfg.framework}"`, null, 'Defina "framework": "nextjs".');
    }
    const cronRadar = (vcfg.crons ?? []).find((c) => c.path === "/api/radar/executar");
    if (cronRadar) {
      registrar("vercel", "ok", "Cron do Radar configurado", `${cronRadar.path} (${cronRadar.schedule})`);
    } else {
      registrar("vercel", "aviso", "Cron /api/radar/executar ausente em vercel.json");
    }
  } catch (e) {
    registrar("vercel", "erro", "vercel.json inválido", e?.message ?? String(e));
  }
}

// -------------------------------------------------- 3. Checagens online (live)
if (!MODO_OFFLINE && !faltandoCore) {
  // 3a. Anthropic
  tituloSecao("3. Anthropic (chamada real mínima)");
  try {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const resposta = await client.messages.create({
      model: modelo,
      max_tokens: 16,
      messages: [{ role: "user", content: "Responda apenas: ok" }],
    });
    const texto = resposta.content.find((b) => b.type === "text")?.text?.trim() ?? "";
    registrar(
      "anthropic",
      "ok",
      "Chave Anthropic validada",
      `modelo: ${resposta.model} · resposta: "${texto}" · tokens: ${resposta.usage.input_tokens}/${resposta.usage.output_tokens}`,
    );
  } catch (e) {
    registrar("anthropic", "erro", "Falha ao chamar a Anthropic", e?.message ?? String(e), "Confira chave, modelo e créditos em console.anthropic.com.");
  }

  // 3b. Supabase — todas as 18 tabelas dos Projetos 0–3 + verificação de RLS
  tituloSecao("4. Supabase (18 tabelas dos Projetos 0–3 + RLS)");
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );

    let erroRede = false;
    for (const [modulo, tabelas] of TABELAS_MODULOS) {
      if (erroRede) break;
      for (const tabela of tabelas) {
        const { data, error } = await supabase.from(tabela).select("*").limit(1);
        if (error) {
          const msg = error.message ?? "";
          if (/fetch failed|ENOTFOUND|ECONNREFUSED|getaddrinfo/i.test(msg)) {
            registrar("supabase", "erro", "Não foi possível alcançar o Supabase", msg, "Confira NEXT_PUBLIC_SUPABASE_URL.");
            erroRede = true;
            break;
          } else if (/does not exist|Could not find the table|schema cache/i.test(msg)) {
            registrar("supabase", "erro", `[${modulo}] Tabela "${tabela}" ausente`, msg, "Execute supabase/schema-completo.sql no SQL Editor.");
          } else if (/JWT|apikey|Invalid/i.test(msg)) {
            registrar("supabase", "erro", "Chave anon do Supabase rejeitada", msg, "Confira NEXT_PUBLIC_SUPABASE_ANON_KEY.");
            erroRede = true;
            break;
          } else {
            registrar("supabase", "erro", `[${modulo}] Erro ao consultar "${tabela}"`, msg);
          }
        } else if (data.length > 0) {
          registrar(
            "supabase",
            "erro",
            `[${modulo}] RLS parece DESLIGADO em "${tabela}"`,
            `Consulta anônima retornou ${data.length} linha(s).`,
            "Reaplique as políticas RLS de supabase/schema-completo.sql imediatamente.",
          );
        } else {
          registrar("supabase", "ok", `[${modulo}] ${tabela} existe e RLS bloqueia anônimo`);
        }
      }
    }
  } catch (e) {
    registrar("supabase", "erro", "Falha ao inicializar cliente Supabase", e?.message ?? String(e));
  }

  // 3c. Resend (somente leitura — lista domínios verificados sem enviar e-mail)
  if (!parecePlaceholder(process.env.RESEND_API_KEY?.trim())) {
    tituloSecao("5. Resend (leitura de domínios verificados)");
    try {
      const resp = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}` },
      });
      if (resp.ok) {
        const payload = await resp.json();
        const dominios = Array.isArray(payload?.data) ? payload.data : [];
        const verificados = dominios.filter((d) => d.status === "verified").length;
        if (verificados > 0) {
          registrar("radar", "ok", "API key do Resend válida", `${verificados} domínio(s) verificado(s) de ${dominios.length}.`);
        } else {
          registrar("radar", "aviso", "Resend respondeu, mas sem domínio verificado", `${dominios.length} domínio(s) cadastrados.`, "Verifique o domínio DNS em resend.com/domains.");
        }
      } else {
        registrar("radar", "erro", `Resend rejeitou a API key (HTTP ${resp.status})`, null, "Confira RESEND_API_KEY em resend.com.");
      }
    } catch (e) {
      registrar("radar", "aviso", "Não foi possível consultar a API do Resend", e?.message ?? String(e));
    }
  }
}

// -------------------------------------------------- 4. Smoke test remoto (--url)
if (!MODO_OFFLINE && URL_ALVO) {
  tituloSecao(`6. Smoke test remoto (${URL_ALVO})`);
  for (const rota of ["/api/versao", "/api/health"]) {
    try {
      const resp = await fetch(`${URL_ALVO}${rota}`);
      const json = await resp.json();
      if (resp.ok) {
        registrar("vercel", "ok", `${rota} respondeu HTTP ${resp.status}`, JSON.stringify(json.servicos ?? json.modulos ?? json));
      } else {
        registrar("vercel", "erro", `${rota} retornou HTTP ${resp.status}`, JSON.stringify(json.servicos ?? json));
      }
    } catch (e) {
      registrar("vercel", "erro", `Falha ao chamar ${URL_ALVO}${rota}`, e?.message ?? String(e));
    }
  }
}

// -------------------------------------------------------- 5. Passo manual Auth
tituloSecao("Checagem manual obrigatória");
registrar(
  "supabase",
  "aviso",
  "Redirect URLs do Supabase Auth",
  "Authentication -> URL Configuration deve listar http://localhost:3000/auth/callback e a URL da Vercel.",
);

// ------------------------------------------------------------------ Resultado
if (MODO_JSON) {
  console.log(
    JSON.stringify(
      {
        status: falhas > 0 ? "erro" : avisos > 0 ? "degradado" : "ok",
        offline: MODO_OFFLINE,
        resumo: {
          ok: resultados.filter((r) => r.status === "ok").length,
          aviso: avisos,
          erro: falhas,
        },
        resultados,
      },
      null,
      2,
    ),
  );
} else {
  console.log("");
  if (falhas === 0) {
    console.log(`${VERDE}Diagnóstico concluído sem falhas críticas.${FIM} (${avisos} aviso(s))\n`);
  } else {
    console.log(`${VERMELHO}${falhas} falha(s) crítica(s) acima.${FIM} Corrija e rode novamente.\n`);
  }
}

if (falhas > 0) process.exit(1);
