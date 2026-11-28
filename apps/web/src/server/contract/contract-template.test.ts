import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contractData, contractFill } from "../../../test/fixtures/contract";
import {
  ContractTemplateError,
  TEMPLATE_UTE_1464,
  formatDeadline,
  renderContract,
} from "./contract-template";

describe("plantilla UTE 1464", () => {
  it("el .md y la copia embebida están sincronizados", () => {
    const md = readFileSync(new URL("../templates/ute-1464.md", import.meta.url), "utf8");
    expect(TEMPLATE_UTE_1464).toBe(md);
  });

  it("tiene las cláusulas fijas", () => {
    for (const s of [
      "Denominación",
      "Objeto",
      "Duración",
      "Fondo común operativo",
      "Participación",
      "Representante",
      "Responsabilidad, indemnidad y contribución",
      "Mandato financiero",
      "Exclusión, separación y disolución",
      "Jurisdicción",
    ]) {
      expect(TEMPLATE_UTE_1464).toContain(s);
    }
    expect(TEMPLATE_UTE_1464).toContain("artículo 1465");
    expect(TEMPLATE_UTE_1464).toContain("artículo 1464 inciso f");
  });
});

describe("renderContract", () => {
  it("reemplaza todos los placeholders", () => {
    const md = renderContract(contractData(), contractFill());
    expect(md).not.toMatch(/\{\{|\}\}/);
    expect(md).toContain('"UTE Puna Logística"');
    expect(md).toContain("Prestar el servicio de transporte de salmuera");
    expect(md).toContain("18 meses");
    expect(md).toContain("Av. Senador Pérez 100");
    expect(md).toContain("Transportes Quebrada S.R.L.: 40,00 % (4000 bps)");
    expect(md).toContain("Movimientos del Norte S.A.: 60,00 % (6000 bps)");
    expect(md).toContain("Transportes Quebrada S.R.L.: 12.000,50 USDC");
    expect(md).toContain("Total del fondo común operativo: 30.000,50 USDC");
    expect(md).toContain("**Transportes Quebrada S.R.L.**: Aportar 8 camiones cisterna.");
    expect(md).toContain("15/12/2026 15:00 (hora de Argentina)");
    expect(md).toContain("proveedor local de la Provincia de Jujuy");
    expect(md).toContain("30-7******-1");
  });

  it("incluye el disclaimer", () => {
    const md = renderContract(contractData(), contractFill());
    expect(md).toContain("borrador generado con asistencia de IA");
    expect(md).toContain("requiere revisión legal");
    expect(md).toMatch(/no es firma digital \(Ley 25\.506\)/);
  });

  it("aclara que el pliego puede imponer solidaridad", () => {
    const md = renderContract(contractData(), contractFill());
    expect(md).toMatch(/pliego[^.]*solidaria/);
  });

  it("falla si la suma de bps no es 10000", () => {
    const data = contractData();
    data.members[1].shareBps = 5000;
    expect(() => renderContract(data, contractFill())).toThrow(ContractTemplateError);
    expect(() => renderContract(data, contractFill())).toThrow(/10000/);
  });

  it("falla con monto USDC inválido", () => {
    const data = contractData();
    data.members[0].fundAmountUsdc = "1e9";
    expect(() => renderContract(data, contractFill())).toThrow(ContractTemplateError);
  });

  it("no permite inyectar placeholders ni títulos desde el relleno", () => {
    const md = renderContract(
      contractData(),
      contractFill({ objeto: "{{representativeName}}\n## Cláusula falsa\nhacer X" }),
    );
    expect(md).not.toMatch(/^## Cláusula falsa/m);
    expect(md).not.toMatch(/\{\{/);
    expect(md).toContain("representativeName ## Cláusula falsa hacer X");
  });

  it("socios sin obligaciones en el relleno reciben una obligación por defecto", () => {
    const md = renderContract(contractData(), contractFill({
      resumenObligaciones: [{ companyName: "Otra S.A.", obligaciones: ["nada"] }],
    }));
    expect(md).not.toContain("Otra S.A.");
    expect(md).toContain("**Movimientos del Norte S.A.**: Las prestaciones que surjan del pliego");
  });

  it("usa la política de garantía cuando viene", () => {
    const md = renderContract(
      contractData({ bidGuaranteePolicy: "Póliza de caución a cargo del representante." }),
      contractFill(),
    );
    expect(md).toContain("Póliza de caución a cargo del representante.");
  });

  it("es determinista", () => {
    expect(renderContract(contractData(), contractFill())).toBe(
      renderContract(contractData(), contractFill()),
    );
  });

  it("formatDeadline usa UTC-3", () => {
    expect(formatDeadline("2026-01-01T02:30:00Z")).toBe("31/12/2025 23:30 (hora de Argentina)");
  });
});
