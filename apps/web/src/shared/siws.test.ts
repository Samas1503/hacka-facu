import { describe, expect, it } from "vitest";

import { buildSiwsMessage } from "./siws";

describe("buildSiwsMessage", () => {
  it("genera el texto exacto de seguridad §2", () => {
    const msg = buildSiwsMessage({
      wallet: "F3pzgy8ygZtmrmRo5hahyTxa4CJ5CFEukCiVUnBTKMAS",
      appUrl: "https://app.example.com",
      nonce: "abc123",
      issuedAt: "2026-11-28T12:00:00.000Z",
    });
    expect(msg).toBe(
      [
        "hacka-facu quiere que inicies sesión con tu cuenta de Solana:",
        "F3pzgy8ygZtmrmRo5hahyTxa4CJ5CFEukCiVUnBTKMAS",
        "",
        "URI: https://app.example.com",
        "Chain: solana:devnet",
        "Nonce: abc123",
        "Issued At: 2026-11-28T12:00:00.000Z",
      ].join("\n"),
    );
  });
});
