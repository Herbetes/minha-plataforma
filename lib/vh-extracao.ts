import type ExcelJS from "exceljs";
import { extractText, getDocumentProxy } from "unpdf";
import type { LinhaPlanilha } from "./vh-planilha";

/**
 * Converte o arquivo enviado em texto para os leitores.
 *
 * Fica fora da rota para que o teste contra documentos reais
 * (`npm run test:reais`) passe pelo MESMO caminho que a produção. Se o teste
 * extraísse o texto de outro jeito, poderia passar enquanto o upload falha.
 */
export async function textoDoArquivo(nome: string, buffer: ArrayBuffer): Promise<string> {
  if (/\.pdf$/i.test(nome)) {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const extraido = await extractText(pdf, { mergePages: true });
    return extraido.text;
  }
  return new TextDecoder().decode(buffer);
}

/** Linhas de uma aba, com fórmula e texto rico reduzidos ao valor mostrado. */
export function linhasDaAba(aba: ExcelJS.Worksheet): LinhaPlanilha[] {
  const linhas: LinhaPlanilha[] = [];
  aba.eachRow({ includeEmpty: true }, (row) => {
    const valores: LinhaPlanilha = [];
    row.eachCell({ includeEmpty: true }, (cell) => {
      const v = cell.value;
      if (v === null || v === undefined) valores.push(null);
      else if (typeof v === "object" && "result" in v) valores.push(String(v.result ?? ""));
      else if (typeof v === "object" && "text" in v) valores.push(String(v.text ?? ""));
      else valores.push(v as string | number);
    });
    linhas.push(valores);
  });
  return linhas;
}
