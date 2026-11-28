#!/usr/bin/env node
/**
 * Sanitizador CLI de extratos bancários (MP-04 — frente Antigravity).
 *
 * Transforma um extrato real local (em extratos-reais/, ignorado pelo Git) em
 * uma fixture anonimizada preservando datas, valores, saldos e layout de colunas.
 *
 * Uso:
 *   npm run sanitizar-extrato -- entrada.csv saida-anonima.csv [--nomes "Nome 1,Nome 2"]
 */

import { readFileSync, writeFileSync } from "node:fs";

const REGEX_CNPJ = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const REGEX_CPF = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const REGEX_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const REGEX_OFX_ACCTID = /(<ACCTID>)([^<\r\n]+)/gi;
const REGEX_OFX_BANKID = /(<BANKID>)([^<\r\n]+)/gi;
const REGEX_OFX_ORG = /(<ORG>)([^<\r\n]+)/gi;
const REGEX_AG_CONTA =
  /\b(Ag(?:ência|encia|\.)?\s*[:#]?\s*)(\d{3,5}(?:-[\dXx])?)(\s*[\/|,\s]+\s*(?:C\/C|Conta|Cc\.?)\s*[:#]?\s*)(\d{4,12}(?:-[\dXx])?)/gi;

function escaparRegex(valor) {
  return valor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const args = process.argv.slice(2);
const entradaPath = args[0];
const saidaPath = args[1];
const idxNomes = args.indexOf("--nomes");
const nomes =
  idxNomes !== -1 && args[idxNomes + 1]
    ? args[idxNomes + 1]
        .split(",")
        .map((n) => n.trim())
        .filter((n) => n.length >= 2)
        .sort((a, b) => b.length - a.length)
    : [];

if (!entradaPath || !saidaPath) {
  console.error(
    'Uso: npm run sanitizar-extrato -- <entrada> <saida> [--nomes "Nome 1,Nome 2"]',
  );
  process.exit(1);
}

let texto = readFileSync(entradaPath, "utf8");
const contadores = { cnpj: 0, cpf: 0, email: 0, conta: 0, nomes: 0 };

texto = texto.replace(REGEX_CNPJ, () => (contadores.cnpj++, "00.000.000/0000-00"));
texto = texto.replace(REGEX_CPF, () => (contadores.cpf++, "000.000.000-00"));
texto = texto.replace(REGEX_EMAIL, () => (contadores.email++, "anonimo@exemplo.invalid"));
texto = texto.replace(REGEX_OFX_ACCTID, (_, tag) => (contadores.conta++, `${tag}000000-0`));
texto = texto.replace(REGEX_OFX_BANKID, (_, tag) => (contadores.conta++, `${tag}000`));
texto = texto.replace(REGEX_OFX_ORG, (_, tag) => (contadores.conta++, `${tag}BANCO-EXEMPLO`));
texto = texto.replace(
  REGEX_AG_CONTA,
  (_, pAg, _ag, pCc) => (contadores.conta++, `${pAg}0000-0${pCc}00000-0`),
);

nomes.forEach((nome, i) => {
  const rotulo = `PARTICIPANTE_${String(i + 1).padStart(2, "0")}`;
  texto = texto.replace(new RegExp(escaparRegex(nome), "gi"), () => {
    contadores.nomes++;
    return rotulo;
  });
});

writeFileSync(saidaPath, texto, "utf8");
console.log(
  `Extrato sanitizado salvo em ${saidaPath} (substituições: ${JSON.stringify(contadores)}).`,
);
