import { describe, expect, it } from "vitest";

import { isValidCuit, maskCuit, normalizeCuit } from "./cuit";

describe("cuit", () => {
  it("normalizeCuit deja solo dígitos", () => {
    expect(normalizeCuit("20-12345678-6")).toBe("20123456786");
    expect(normalizeCuit("20123456786")).toBe("20123456786");
    expect(() => normalizeCuit("123")).toThrowError();
  });

  it("isValidCuit acepta dígitos verificadores correctos", () => {
    expect(isValidCuit("20123456786")).toBe(true);
    expect(isValidCuit("20-12345678-6")).toBe(true);
    expect(isValidCuit("20939876529")).toBe(true);
    expect(isValidCuit("23111222339")).toBe(true);
  });

  it("isValidCuit rechaza dv incorrecto o longitud incorrecta", () => {
    expect(isValidCuit("20123456785")).toBe(false);
    expect(isValidCuit("30500017215")).toBe(false);
    expect(isValidCuit("123")).toBe(false);
    expect(isValidCuit("abcdefghijk")).toBe(false);
  });

  it("maskCuit deja solo los extremos", () => {
    expect(maskCuit("20-12345678-6")).toBe("20-XXXXXXXX-6");
    expect(maskCuit("23111222339")).toBe("23-XXXXXXXX-9");
  });
});
