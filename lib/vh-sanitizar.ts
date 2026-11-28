/**
 * Sanitizador de extratos bancários para testes locais (MP-04 — frente Antigravity).
 *
 * Objetivo: transformar extratos reais (CSV, OFX ou texto extraído de PDF, incluindo
 * o layout do Banco do Brasil com CPF/CNPJ sem pontuação e CPF com zeros à esquerda
 * em 14 dígitos) em fixtures anonimizadas para o Vitest, preservando datas, valores
 * monetários, saldos, números de documento do banco e layout de colunas — sem jamais
 * subir PII para o GitHub ou Google Drive.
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

const REGEX_CNPJ_FORMATADO = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const REGEX_CPF_FORMATADO = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const REGEX_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const REGEX_OFX_ACCTID = /(<ACCTID>)([^<\r\n]+)/gi;
const REGEX_OFX_BANKID = /(<BANKID>)([^<\r\n]+)/gi;
const REGEX_OFX_ORG = /(<ORG>)([^<\r\n]+)/gi;
const REGEX_AG_CONTA =
  /\b(Ag(?:ência|encia|\.)?\s*[:#]?\s*)(\d{3,5}(?:-[\dXx])?)(\s*[\/|,\s]+\s*(?:C\/C|Conta|Cc\.?)\s*[:#]?\s*)(\d{4,12}(?:-[\dXx])?)/gi;

/**
 * Linha de detalhe de Pix/TED no extrato do Banco do Brasil:
 * ex.: "03/08 16:02 12345678000199 EMPRESA EXEM" ou "05/08 11:32 00007597761996 NOME"
 */
const REGEX_DETALHE_BB = /^(\s*\d{2}\/\d{2}\s+\d{2}:\d{2}\s+)(\d{11}|\d{14})\b/gm;
const REGEX_DIGITOS_14 = /\b(\d{14})\b/g;
const REGEX_DIGITOS_11 = /\b(\d{11})\b/g;
const REGEX_CNPJ_FILIAL = /^\d{8}(?:0001|0002)\d{2}$/;

const MASCARA_CPF_11 = "00000000000";
const MASCARA_DOC_14 = "00000000000000";

function escaparRegex(valor: string): string {
  return valor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function todosDigitosIguais(d: string): boolean {
  return /^(\d)\1+$/.test(d);
}

/** Validação oficial de dígito verificador de CPF (módulo 11). */
export function cpfValido(digitos: string): boolean {
  if (!/^\d{11}$/.test(digitos) || todosDigitosIguais(digitos)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) soma += Number(digitos[i]) * (10 - i);
  let dv1 = (soma * 10) % 11;
  if (dv1 === 10) dv1 = 0;
  if (dv1 !== Number(digitos[9])) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) soma += Number(digitos[i]) * (11 - i);
  let dv2 = (soma * 10) % 11;
  if (dv2 === 10) dv2 = 0;
  return dv2 === Number(digitos[10]);
}

/** Validação oficial de dígito verificador de CNPJ (módulo 11). */
export function cnpjValido(digitos: string): boolean {
  if (!/^\d{14}$/.test(digitos) || todosDigitosIguais(digitos)) return false;

  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let soma = 0;
  for (let i = 0; i < 12; i++) soma += Number(digitos[i]) * pesos1[i];
  const r1 = soma % 11;
  const dv1 = r1 < 2 ? 0 : 11 - r1;
  if (dv1 !== Number(digitos[12])) return false;

  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  soma = 0;
  for (let i = 0; i < 13; i++) soma += Number(digitos[i]) * pesos2[i];
  const r2 = soma % 11;
  const dv2 = r2 < 2 ? 0 : 11 - r2;
  return dv2 === Number(digitos[13]);
}

function classificarDoc14SemPontuacao(d: string): "cpf" | "cnpj" | null {
  if (d === MASCARA_DOC_14) return null;
  if (d.startsWith("000") && cpfValido(d.slice(3))) return "cpf";
  if (cnpjValido(d) || REGEX_CNPJ_FILIAL.test(d)) return "cnpj";
  return null;
}

/**
 * Mascara dados pessoais e bancários preservando datas, valores, saldos e
 * números sequenciais de documento do banco.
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

  // 1. CNPJ formatado (antes do CPF para não haver colisão parcial)
  texto = texto.replace(REGEX_CNPJ_FORMATADO, () => {
    substituicoes.cnpj++;
    return "00.000.000/0000-00";
  });

  // 2. CPF formatado
  texto = texto.replace(REGEX_CPF_FORMATADO, () => {
    substituicoes.cpf++;
    return "000.000.000-00";
  });

  // 3. Linha de detalhe do BB (DD/MM HH:MM <CPF/CNPJ sem pontuação>)
  //    Garante mascaramento mesmo para CPFs com zeros à esquerda (14 dígitos) ou
  //    CNPJs/CPFs de teste sem dígito verificador válido.
  texto = texto.replace(
    REGEX_DETALHE_BB,
    (match: string, prefixo: string, doc: string) => {
      if (doc === MASCARA_DOC_14 || doc === MASCARA_CPF_11) return match;
      if (doc.length === 11 || doc.startsWith("000")) {
        substituicoes.cpf++;
      } else {
        substituicoes.cnpj++;
      }
      return `${prefixo}${doc.length === 14 ? MASCARA_DOC_14 : MASCARA_CPF_11}`;
    },
  );

  // 4. Sequências de 14 dígitos sem pontuação fora da linha de detalhe do BB
  //    (CNPJ válido, padrão filial 0001/0002 ou CPF com zeros à esquerda 000+CPF).
  texto = texto.replace(REGEX_DIGITOS_14, (doc: string) => {
    const tipo = classificarDoc14SemPontuacao(doc);
    if (!tipo) return doc;
    if (tipo === "cpf") substituicoes.cpf++;
    else substituicoes.cnpj++;
    return MASCARA_DOC_14;
  });

  // 5. Sequências de 11 dígitos sem pontuação (CPF válido pelo dígito verificador)
  texto = texto.replace(REGEX_DIGITOS_11, (doc: string) => {
    if (doc === MASCARA_CPF_11 || !cpfValido(doc)) return doc;
    substituicoes.cpf++;
    return MASCARA_CPF_11;
  });

  // 6. E-mails
  texto = texto.replace(REGEX_EMAIL, () => {
    substituicoes.email++;
    return "anonimo@exemplo.invalid";
  });

  // 7. Tags OFX de conta/banco/organização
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

  // 8. Padrões textuais "Agência 1234-5 / Conta 12345-6"
  texto = texto.replace(
    REGEX_AG_CONTA,
    (_, pAg: string, _ag: string, pCc: string) => {
      substituicoes.contaBancaria++;
      return `${pAg}0000-0${pCc}00000-0`;
    },
  );

  // 9. Nomes sensíveis informados explicitamente (ordenados do maior para o menor)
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
 * Verifica se restou algum padrão real (não mascarado) de CPF, CNPJ (com ou sem
 * pontuação, inclusive formato BB de 14 dígitos) ou e-mail.
 */
export function detectarPiiResidual(texto: string): string[] {
  const achados = new Set<string>();

  for (const m of texto.match(REGEX_CNPJ_FORMATADO) ?? []) {
    if (m !== "00.000.000/0000-00") achados.add("cnpj");
  }
  for (const m of texto.match(REGEX_CPF_FORMATADO) ?? []) {
    if (m !== "000.000.000-00") achados.add("cpf");
  }
  for (const m of texto.match(REGEX_EMAIL) ?? []) {
    if (m !== "anonimo@exemplo.invalid") achados.add("email");
  }

  // Linhas de detalhe do BB (DD/MM HH:MM <11 ou 14 dígitos>)
  for (const match of texto.matchAll(REGEX_DETALHE_BB)) {
    const doc = match[2];
    if (doc === MASCARA_DOC_14 || doc === MASCARA_CPF_11) continue;
    if (doc.length === 11 || doc.startsWith("000")) achados.add("cpf");
    else achados.add("cnpj");
  }

  // 14 dígitos sem pontuação
  for (const match of texto.matchAll(REGEX_DIGITOS_14)) {
    const tipo = classificarDoc14SemPontuacao(match[1]);
    if (tipo) achados.add(tipo);
  }

  // 11 dígitos sem pontuação
  for (const match of texto.matchAll(REGEX_DIGITOS_11)) {
    const doc = match[1];
    if (doc !== MASCARA_CPF_11 && cpfValido(doc)) achados.add("cpf");
  }

  return Array.from(achados);
}
