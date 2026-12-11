import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Construit sans écrire le mot en clair pour que ce fichier ne se détecte pas lui-même.
const FORBIDDEN = new RegExp(["easy", "call"].join("\\s*"), "i");
const ROOT = join(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

describe("exclusion du module d'appels hors périmètre", () => {
  it("aucun fichier source ne référence la performance d'appels exclue", () => {
    const offenders = files(ROOT).filter((f) => FORBIDDEN.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
