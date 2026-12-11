import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ENGINE = join(__dirname, "..");
const sources = readdirSync(ENGINE)
  .filter((f) => f.endsWith(".ts"))
  .map((f) => ({ file: f, code: readFileSync(join(ENGINE, f), "utf8") }));

describe("pureté du moteur headless", () => {
  it("trouve les modules du moteur", () => {
    expect(sources.length).toBeGreaterThanOrEqual(11);
  });

  it.each(sources)("$file n'importe ni react, ni next, ni module DOM", ({ code }) => {
    const imports = [...code.matchAll(/from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    for (const spec of imports) {
      expect(spec).not.toMatch(/^(react|react-dom|next)(\/|$)/);
      expect(spec).not.toMatch(/^node:/);
    }
  });

  it.each(sources)("$file n'utilise aucune globale navigateur", ({ code }) => {
    const stripped = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(stripped).not.toMatch(/\b(window|document|localStorage|sessionStorage|navigator|HTMLElement|requestAnimationFrame)\b/);
  });

  it.each(sources)("$file ne mentionne pas le module d'appels exclu", ({ code }) => {
    expect(code.toLowerCase()).not.toContain(["easy", "call"].join(""));
  });
});
