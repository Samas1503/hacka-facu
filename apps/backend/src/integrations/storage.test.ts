import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@vercel/blob", () => ({
  put: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
}));

import { del, get, put } from "@vercel/blob";
import { docPath, StorageService } from "./storage";

const mockedPut = vi.mocked(put);
const mockedGet = vi.mocked(get);
const mockedDel = vi.mocked(del);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("StorageService", () => {
  it("putPrivate sube con access private y contentType", async () => {
    const svc = new StorageService();
    const bytes = new Uint8Array([1, 2, 3]);
    await svc.putPrivate("docs/c1/x.bin", bytes, "application/octet-stream");
    expect(mockedPut).toHaveBeenCalledWith(
      "docs/c1/x.bin",
      Buffer.from(bytes),
      {
        access: "private",
        contentType: "application/octet-stream",
      },
    );
  });

  it("get lee el stream completo", async () => {
    const data = new Uint8Array([9, 8, 7, 6]);
    mockedGet.mockResolvedValue({
      statusCode: 200,
      stream: new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(data.subarray(0, 2));
          c.enqueue(data.subarray(2));
          c.close();
        },
      }),
      headers: new Headers(),
      blob: {} as never,
    });
    const svc = new StorageService();
    expect(await svc.get("docs/c1/x.bin")).toEqual(data);
    expect(mockedGet).toHaveBeenCalledWith("docs/c1/x.bin", {
      access: "private",
    });
  });

  it("get lanza si no existe", async () => {
    mockedGet.mockResolvedValue(null);
    await expect(new StorageService().get("nope")).rejects.toThrowError();
  });

  it("delete delega en del", async () => {
    await new StorageService().delete("docs/c1/x.bin");
    expect(mockedDel).toHaveBeenCalledWith("docs/c1/x.bin");
  });
});

describe("docPath", () => {
  it("docs/{companyId}/{uuid}.bin", () => {
    const p = docPath("company-1");
    expect(p).toMatch(
      /^docs\/company-1\/[0-9a-f-]{36}\.bin$/,
    );
  });
});
