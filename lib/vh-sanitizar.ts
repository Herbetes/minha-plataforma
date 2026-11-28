/**
 * Sanitizador de extratos bancários para testes locais (MP-04 — frente Antigravity).
 *
 * Objetivo: permitir transformar extratos reais (CSV, OFX ou texto extraído de PDF)
 * em fixtures anonimizadas para o Vitest, preservando datas, valores monetários,
 * saldos e layout de colunas — sem jamais subir CPF, CNPJ, conta, e-mail ou nomes
 * de locatários para o GitHub ou para o Google Drive.
 */

export interface OpcoesSanitizacao {
  /** Lista opcional de nomes próprios/empresas a substituir de forma determinística. */
  nomesSensiveis?: string[];
}

export interface ResultadoSanitizacao {
  texto: string;
  substituicoes: {
    cpf: number;
    cnpj: number;
    email: number;
    contaBancaria: number;
    nomes: number;
  };
  piiResidual: string[];
}

const REGEX_CNPJ = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const REGEX_CPF = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const REGEX_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const REGEX_OFX_ACCTID = /(<ACCTID>)([^<\r\n]+)/gi;
const REGEX_OFX_BANKID = /(<BANKID>)([^<\r\n]+)/gi;
const REGEX_OFX_ORG = /(<ORG>)([^<\r\n]+)/gi;
const REGEX_AG_CONTA =
  /\b(Ag(?:ência|encia|\.)?\s*[:#]?\s*)(\d{3,5}(?:-[\dXx])?)(\s*[\/|,\s]+\s*(?:C\/C|Conta|Cc\.?)\s*[:#]?\s*)(\d{4,12}(?:-[\dXx])?)/gi;

function escaparRegex(valor: string): string {
  return valor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Mascara dados pessoais e bancários preservando datas, valores e saldos.
 */
export function sanitizarExtrato(
  entrada: string,
  opcoes: OpcoesSanitizacao = {},
): ResultadoSanitizacao {
  let texto = entrada;
  const substituicoes = {
    cpf: 0,
    cnpj: 0,
    email: 0,
    contaBancaria: 0,
    nomes: 0,
  };

  // 1. CNPJ (antes do CPF para não haver colisão parcial)
  texto = texto.replace(REGEX_CNPJ, () => {
    substituicoes.cnpj++;
    return "00.000.000/0000-00";
  });

  // 2. CPF
  texto = texto.replace(REGEX_CPF, () => {
    substituicoes.cpf++;
    return "000.000.000-00";
  });

  // 3. E-mails
  texto = texto.replace(REGEX_EMAIL, () => {
    substituicoes.email++;
    return "anonimo@exemplo.invalid";
  });

  // 4. Tags OFX de conta/banco/organização
  texto = texto.replace(REGEX_OFX_ACCTID, (_, tag: string) => {
    substituicoes.contaBancaria++;
    return `${tag}000000-0`;
  });
  texto = texto.replace(REGEX_OFX_BANKID, (_, tag: string) => {
    substituicoes.contaBancaria++;
    return `${tag}000`;
  });
  texto = texto.replace(REGEX_OFX_ORG, (_, tag: string) => {
    substituicoes.contaBancaria++;
    return `${tag}BANCO-EXEMPLO`;
  });

  // 5. Padrões textuais "Agência 1234-5 / Conta 12345-6"
  texto = texto.replace(
    REGEX_AG_CONTA,
    (_, pAg: string, _ag: string, pCc: string) => {
      substituicoes.contaBancaria++;
      return `${pAg}0000-0${pCc}00000-0`;
    },
  );

  // 6. Nomes sensíveis informados explicitamente (ordenados do maior para o menor)
  const nomes = (opcoes.nomesSensiveis ?? [])
    .map((n) => n.trim())
    .filter((n) => n.length >= 2)
    .sort((a, b) => b.length - a.length);

  nomes.forEach((nome, idx) => {
    const rotulo = `PARTICIPANTE_${String(idx + 1).padStart(2, "0")}`;
    const re = new RegExp(escaparRegex(nome), "gi");
    texto = texto.replace(re, () => {
      substituicoes.nomes++;
      return rotulo;
    });
  });

  return {
    texto,
    substituicoes,
    piiResidual: detectarPiiResidual(texto),
  };
}

/**
 * Verifica se restou algum padrão real (não mascarado) de CPF, CNPJ ou e-mail.
 */
export function detectarPiiResidual(texto: string): string[] {
  const achados: string[] = [];

  for (const m of texto.match(REGEX_CNPJ) ?? []) {
    if (m !== "00.000.000/0000-00") achados.push("cnpj");
  }
  for (const m of texto.match(REGEX_CPF) ?? []) {
    if (m !== "000.000.000-00") achados.push("cpf");
  }
  for (const m of texto.match(REGEX_EMAIL) ?? []) {
    if (m !== "anonimo@exemplo.invalid") achados.push("email");
  }

  return Array.from(new Set(achados));
}
