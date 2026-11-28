import { describe, expect, it } from "vitest";
import {
  cnpjValido,
  cpfValido,
  detectarPiiResidual,
  sanitizarExtrato,
} from "@/lib/vh-sanitizar";

describe("sanitizarExtrato (MP-04)", () => {
  it("mascara CPF, CNPJ, e-mail, agência/conta e nomes preservando datas e valores", () => {
    const bruto = [
      "Agência: 3456-7 / Conta: 987654-3",
      "05/11/2026;PIX RECEBIDO JOAO DA SILVA 123.456.789-01;2.500,00;C",
      "06/11/2026;TED EMPRESA ALPHA LTDA 12.345.678/0001-99 contato@alpha.com.br;4.850,50;C",
      "SALDO FINAL;7.350,50",
    ].join("\n");

    const res = sanitizarExtrato(bruto, {
      nomesSensiveis: ["JOAO DA SILVA", "EMPRESA ALPHA LTDA"],
    });

    expect(res.piiResidual).toEqual([]);
    expect(res.substituicoes.cpf).toBe(1);
    expect(res.substituicoes.cnpj).toBe(1);
    expect(res.substituicoes.email).toBe(1);
    expect(res.substituicoes.contaBancaria).toBe(1);
    expect(res.substituicoes.nomes).toBe(2);

    // Zero PII no texto final
    expect(res.texto).not.toContain("123.456.789-01");
    expect(res.texto).not.toContain("12.345.678/0001-99");
    expect(res.texto).not.toContain("contato@alpha.com.br");
    expect(res.texto).not.toContain("JOAO DA SILVA");
    expect(res.texto).not.toContain("3456-7");

    // Datas, valores e saldos 100% preservados
    expect(res.texto).toContain("05/11/2026");
    expect(res.texto).toContain("2.500,00");
    expect(res.texto).toContain("4.850,50");
    expect(res.texto).toContain("SALDO FINAL;7.350,50");
  });

  it("mascara CNPJ sem pontuação e CPF com zeros à esquerda no layout real do BB sem apagar documento do banco", () => {
    const extratoBB = [
      "3.000,00 (+)",
      "03/08/2026 14397 41602423362072",
      "Pix - Recebido",
      "03/08 16:02 12345678000199 EMPRESA EXEM",
      "05/08/2026 2.900,00 (+)14397 51132137894702",
      "Pix - Recebido",
      "05/08 11:32 00012345678909 PAGADOR EXE",
    ].join("\n");

    // Antes de sanitizar, detectarPiiResidual precisa acusar CNPJ e CPF sem pontuação
    expect(detectarPiiResidual(extratoBB)).toEqual(
      expect.arrayContaining(["cnpj", "cpf"]),
    );

    const res = sanitizarExtrato(extratoBB, {
      nomesSensiveis: ["EMPRESA EXEM", "PAGADOR EXE"],
    });

    expect(res.piiResidual).toEqual([]);
    expect(res.texto).not.toContain("12345678000199");
    expect(res.texto).not.toContain("00012345678909");
    expect(res.texto).not.toContain("EMPRESA EXEM");
    expect(res.texto).not.toContain("PAGADOR EXE");

    // Preserva os números sequenciais de documento do banco e os valores
    expect(res.texto).toContain("41602423362072");
    expect(res.texto).toContain("51132137894702");
    expect(res.texto).toContain("03/08 16:02 00000000000000 PARTICIPANTE_01");
    expect(res.texto).toContain("05/08 11:32 00000000000000 PARTICIPANTE_02");
    expect(res.texto).toContain("3.000,00 (+)");
    expect(res.texto).toContain("2.900,00 (+)");
  });

  it("mascara CPF (11 dígitos) e CNPJ (14 dígitos) válidos sem pontuação fora de linha de detalhe do BB", () => {
    const texto = "Pagador CPF 52998224725 e empresa CNPJ 11222333000181; doc banco 41602423362072";
    expect(cpfValido("52998224725")).toBe(true);
    expect(cnpjValido("11222333000181")).toBe(true);
    expect(detectarPiiResidual(texto)).toEqual(
      expect.arrayContaining(["cpf", "cnpj"]),
    );

    const res = sanitizarExtrato(texto);
    expect(res.piiResidual).toEqual([]);
    expect(res.texto).toContain("00000000000");
    expect(res.texto).toContain("00000000000000");
    expect(res.texto).toContain("41602423362072");
    expect(res.texto).not.toContain("52998224725");
    expect(res.texto).not.toContain("11222333000181");
  });

  it("mascara tags OFX sensíveis sem alterar lançamentos", () => {
    const ofx = [
      "<ORG>BANCO DO BRASIL",
      "<BANKID>001",
      "<ACCTID>123456-7",
      "<TRNAMT>1500.00",
    ].join("\n");

    const res = sanitizarExtrato(ofx);
    expect(res.texto).toContain("<ORG>BANCO-EXEMPLO");
    expect(res.texto).toContain("<BANKID>000");
    expect(res.texto).toContain("<ACCTID>000000-0");
    expect(res.texto).toContain("<TRNAMT>1500.00");
    expect(res.substituicoes.contaBancaria).toBe(3);
  });

  it("detecta PII residual quando o texto não foi sanitizado", () => {
    expect(detectarPiiResidual("CPF 111.222.333-44 e a@b.com")).toEqual([
      "cpf",
      "email",
    ]);
    expect(
      detectarPiiResidual("CPF 000.000.000-00 e anonimo@exemplo.invalid"),
    ).toEqual([]);
  });
});
