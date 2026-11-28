#!/usr/bin/env node
/**
 * Sanitizador CLI de extratos bancários (MP-04 — frente Antigravity).
 *
 * Usa diretamente o motor único em `lib/vh-sanitizar.ts` (zero duplicação de regex)
 * e valida `piiResidual` ao final antes de liberar a fixture.
 *
 * Uso:
 *   npm run sanitizar-extrato -- entrada.csv saida-anonima.csv [--nomes "Nome 1,Nome 2"]
 */

import { readFileSync, writeFileSync } from "node:fs";
import { sanitizarExtrato } from "../lib/vh-sanitizar.ts";

const args = process.argv.slice(2);
const entradaPath = args[0];
const saidaPath = args[1];
const idxNomes = args.indexOf("--nomes");
const nomesSensiveis =
  idxNomes !== -1 && args[idxNomes + 1]
    ? args[idxNomes + 1]
        .split(",")
        .map((n) => n.trim())
        .filter((n) => n.length >= 2)
    : [];

if (!entradaPath || !saidaPath) {
  console.error(
    'Uso: npm run sanitizar-extrato -- <entrada> <saida> [--nomes "Nome 1,Nome 2"]',
  );
  process.exit(1);
}

const bruto = readFileSync(entradaPath, "utf8");
const resultado = sanitizarExtrato(bruto, { nomesSensiveis });

writeFileSync(saidaPath, resultado.texto, "utf8");

if (resultado.piiResidual.length > 0) {
  console.error(
    `ATENÇÃO: PII residual detectado (${resultado.piiResidual.join(", ")}) em ${saidaPath}. Revise antes de versionar.`,
  );
  process.exit(2);
}

console.log(
  `Extrato sanitizado salvo em ${saidaPath} (substituições: ${JSON.stringify(resultado.substituicoes)}; piiResidual: []).`,
);
