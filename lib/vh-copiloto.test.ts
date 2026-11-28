import { describe, expect, it } from "vitest";
import { resumirRevisao } from "./vh-copiloto";

const contrato = { id: "a", categoria: "aluguel", contract_id: "x" };
const semContrato = { ...contrato, id: "b", contract_id: null };
const outro = { ...semContrato, id: "c", categoria: "outro" };
const conferir = "Conferir sugestão de conciliação";
const vinculo = "Conferir aluguel sem contrato vinculado";
const categoria = "Revisar lançamento classificado como outro";

describe("Copiloto do fechamento", () => {
  it.each([
    { dados: [], motivos: [] },
    { dados: [contrato], motivos: [conferir] },
    { dados: [semContrato], motivos: [vinculo] },
    { dados: [outro], motivos: [categoria] },
    { dados: [{ ...semContrato, categoria: "darf" }], motivos: [conferir] },
    { dados: [{ ...semContrato, categoria: "dividendo" }], motivos: [conferir] },
    { dados: [semContrato, contrato, outro], motivos: [vinculo, conferir, categoria] },
  ])("resume os motivos de $dados", ({ dados, motivos }) => {
    const grupos = resumirRevisao(dados, dados.length);
    expect(grupos?.map(g => g.motivo)).toEqual(motivos);
    expect(grupos?.reduce((s, g) => s + g.quantidade, 0)).toBe(dados.length);
  });
  it("agrupa duas ocorrências e aponta para a primeira", () => {
    expect(resumirRevisao([outro, { ...outro, id: "d" }], 2)).toEqual([
      { motivo: categoria, quantidade: 2, primeira: "c" },
    ]);
  });
  it("sinaliza falha de leitura", () => expect(resumirRevisao([], null)).toBeNull());
  it("sinaliza leitura truncada", () => expect(resumirRevisao([outro], 2)).toBeNull());
});
