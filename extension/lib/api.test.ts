import { describe, expect, it, vi } from "vitest";
import { API_URL, createApi } from "./api";

function reply(status: number, body?: unknown) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}

describe("createApi", () => {
  it("lookup devuelve { exists, status }", async () => {
    const f = reply(200, { exists: true, status: "todo" });
    const res = await createApi(f).lookup("two-sum");
    expect(res).toEqual({ ok: true, data: { exists: true, status: "todo" } });
    expect(f.mock.calls[0]![0]).toBe(`${API_URL}/problems/two-sum`);
  });

  it("si la app no responde, el error es offline", async () => {
    const f = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("NetworkError"));
    const res = await createApi(f).health();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe("offline");
  });

  it("add manda el token y el cuerpo", async () => {
    const f = reply(201, { slug: "two-sum", title: "Two Sum", difficulty: "Easy", metadataOk: true });
    const res = await createApi(f).add(" tok ", { input: "two-sum", priority: 2, note: "n" });
    expect(res.ok).toBe(true);
    const init = f.mock.calls[0]![1]!;
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual({ input: "two-sum", priority: 2, note: "n" });
  });

  it("sin token no llama a la app", async () => {
    const f = reply(201, {});
    const res = await createApi(f).add("  ", { input: "two-sum", priority: 1 });
    expect(f).not.toHaveBeenCalled();
    if (!res.ok) expect(res.error.kind).toBe("no_token");
  });

  it("traduce los errores de la app", async () => {
    const dup = await createApi(reply(409, { kind: "duplicate", message: "«two-sum» ya está en tu lista" })).add("t", {
      input: "two-sum",
      priority: 1,
    });
    expect(dup).toEqual({ ok: false, error: { kind: "duplicate", message: "«two-sum» ya está en tu lista" } });

    const db = await createApi(reply(500, { kind: "db", message: "x" })).lookup("a");
    if (!db.ok) expect(db.error.kind).toBe("other");
  });

  it("checkToken acepta 204 y rechaza 401", async () => {
    expect(await createApi(reply(204)).checkToken("t")).toEqual({ ok: true, data: undefined });
    const bad = await createApi(reply(401, { kind: "unauthorized", message: "token inválido" })).checkToken("t");
    if (!bad.ok) expect(bad.error.kind).toBe("unauthorized");
  });
});
