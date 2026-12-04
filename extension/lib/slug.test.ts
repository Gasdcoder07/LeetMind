import { describe, expect, it } from "vitest";
import { parseSlug } from "./slug";

// Mismos casos que los tests de `parse_slug` en Rust.
describe("parseSlug", () => {
  it("acepta URLs de problemas", () => {
    expect(parseSlug("https://leetcode.com/problems/two-sum/")).toBe("two-sum");
    expect(parseSlug("https://leetcode.com/problems/two-sum/description/")).toBe("two-sum");
    expect(parseSlug("https://leetcode.com/problems/two-sum/solutions/123/?envType=daily")).toBe("two-sum");
    expect(parseSlug("leetcode.com/problems/Two-Sum#x")).toBe("two-sum");
  });

  it("acepta un slug suelto", () => {
    expect(parseSlug("  lru-cache ")).toBe("lru-cache");
    expect(parseSlug("3sum")).toBe("3sum");
  });

  it("rechaza lo demás", () => {
    for (const bad of ["", "  ", "https://google.com", "leetcode.com/problemset/", "-a", "a-", "dos palabras", "a_b"]) {
      expect(parseSlug(bad)).toBeNull();
    }
  });
});
