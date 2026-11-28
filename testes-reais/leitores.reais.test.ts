/**
 * Leitores da VH contra DOCUMENTOS REAIS.
 *
 *   npm run test:reais
 *
 * Por que existe: o leitor de extrato já passou nos testes e leu zero
 * lançamentos do extrato de verdade (ROADMAP, "A lição mais cara"). Teste com
 * dado inventado só prova o que eu achei que o banco faz. Este prova o que ele
 * faz — e avisa se o banco mudar o layout.
 *
 * Os documentos ficam em `documentos-reais/` (ou na pasta de VH_DOCS_REAIS),
 * que está no .gitignore e NUNCA vai para o repositório nem para o Drive:
 *
 *   documentos-reais/extratos/   *.pdf  *.csv  *.ofx
 *   documentos-reais/planilhas/  *.xlsx  (planilha de condomínios)
 *
 * Sem a pasta, o teste é pulado com aviso. A saída mostra só número de arquivo
 * e contagens — nunca nome de arquivo, histórico ou valor — para poder ser
 * colada em qualquer IA sem expor dado de locatário.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { lerCSV, lerOFX } from "@/lib/vh";
import {
  classificarArquivo,
  conferirSaldo,
  lerExtratoPDF,
  valoresConferem,
} from "@/lib/vh-arquivos";
import { linhasDaAba, textoDoArquivo } from "@/lib/vh-extracao";
import { lerCondominios } from "@/lib/vh-planilha";

const PASTA = process.env.VH_DOCS_REAIS ?? join(process.cwd(), "documentos-reais");

function arquivos(sub: string, extensoes: RegExp): string[] {
  const dir = join(PASTA, sub);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => extensoes.test(n))
    .sort()
    .map((n) => join(dir, n));
}

function buffer(caminho: string): ArrayBuffer {
  const b = readFileSync(caminho);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

const extratos = arquivos("extratos", /\.(pdf|csv|ofx)$/i);
const planilhas = arquivos("planilhas", /\.(xlsx|xlsm)$/i);

if (extratos.length + planilhas.length === 0) {
  console.warn(
    `\n  Nenhum documento real em ${PASTA}.\n` +
      "  Coloque extratos em extratos/ e a planilha em planilhas/ (pasta fora do Git).\n",
  );
}

describe.skipIf(extratos.length === 0)("extratos reais", () => {
  extratos.forEach((caminho, i) => {
    const ext = caminho.split(".").pop()!.toLowerCase();
    const rotulo = `extrato #${i + 1} (${ext})`;

    it(`${rotulo}: lê lançamentos${ext === "pdf" ? " e fecha o saldo" : ""}`, async () => {
      const texto = await textoDoArquivo(caminho, buffer(caminho));

      if (ext === "pdf") {
        expect(classificarArquivo(caminho, texto), "não foi reconhecido como extrato").toBe(
          "extrato",
        );

        const leitura = lerExtratoPDF(texto);
        const valores = valoresConferem(texto, leitura.lancamentos);
        const saldo = conferirSaldo(leitura);
        console.info(
          `  ${rotulo}: ${leitura.lancamentos.length} lançamentos, ` +
            `${leitura.ignoradas} linhas ignoradas, saldo ${
              saldo.confere === null ? "sem saldo no documento" : saldo.confere ? "fecha" : "NÃO fecha"
            }`,
        );

        expect(leitura.lancamentos.length, "nenhum lançamento lido").toBeGreaterThan(0);
        expect(valores.ok, `${valores.ausentes.length} valor(es) lido(s) que não estão no PDF`).toBe(
          true,
        );
        expect(saldo.confere, `saldo não fecha por ${saldo.diferencaCentavos} centavos`).not.toBe(
          false,
        );
        return;
      }

      const leitura = ext === "csv" ? lerCSV(texto) : lerOFX(texto);
      console.info(
        `  ${rotulo}: ${leitura.lancamentos.length} lançamentos, ${leitura.ignoradas} linhas ignoradas`,
      );
      expect(leitura.lancamentos.length, "nenhum lançamento lido").toBeGreaterThan(0);
    });
  });
});

describe.skipIf(planilhas.length === 0)("planilhas de condomínio reais", () => {
  planilhas.forEach((caminho, i) => {
    const rotulo = `planilha #${i + 1}`;

    it(`${rotulo}: alguma aba traz imóvel e valor`, async () => {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer(caminho));

      const porAba = wb.worksheets.map((aba) => lerCondominios(linhasDaAba(aba)).condominios.length);
      console.info(
        `  ${rotulo}: ${wb.worksheets.length} aba(s), condomínios por aba: ${porAba.join(", ") || "nenhuma"}`,
      );

      expect(Math.max(0, ...porAba), "nenhuma aba com colunas de imóvel e valor").toBeGreaterThan(0);
    });
  });
});
