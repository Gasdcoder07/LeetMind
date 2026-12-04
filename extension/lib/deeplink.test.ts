import { describe, expect, it } from "vitest";
import { deepLinkUrl } from "./deeplink";

describe("deepLinkUrl", () => {
  it("usa el slug, la prioridad y la nota", () => {
    expect(deepLinkUrl({ input: "https://leetcode.com/problems/Two-Sum/", priority: 2, note: " ojo aquí " })).toBe(
      "leetminder://add?slug=two-sum&priority=2&note=ojo+aqu%C3%AD",
    );
  });

  it("omite la nota vacía", () => {
    expect(deepLinkUrl({ input: "two-sum", priority: 1, note: "  " })).toBe("leetminder://add?slug=two-sum&priority=1");
  });

  it("rechaza entradas que no son problemas", () => {
    expect(deepLinkUrl({ input: "https://example.com", priority: 1 })).toBeNull();
  });
});
