import { describe, expect, it } from "vitest";
import { detectarPiiResidual, sanitizarExtrato } from "@/lib/vh-sanitizar";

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
