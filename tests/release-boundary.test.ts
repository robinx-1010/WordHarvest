import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const projectRoot = process.cwd();

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (entry.endsWith(".ts")) {
      files.push(path);
    }
  }
  return files;
}

describe("Phase 4 production release boundary", () => {
  it("keeps mock test helpers outside the production source tree", () => {
    expect(existsSync(resolve(projectRoot, "src/ai/mock-provider.ts"))).toBe(false);
    expect(existsSync(resolve(projectRoot, "tests/helpers/mock-provider.ts"))).toBe(true);
    const main = readFileSync(resolve(projectRoot, "src/main.ts"), "utf8");
    expect(main).not.toMatch(/mock-provider|MockWordProvider|setMockProviderForTesting/u);
    for (const file of sourceFiles(resolve(projectRoot, "src"))) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/from\s+["'][^"']*tests\//u);
      expect(source).not.toMatch(/mock-local-key|sk-dummy-test-key-not-real/u);
    }
  });

  it("declares a release command and requires the end-user installation guide", () => {
    const packageJson = JSON.parse(
      readFileSync(resolve(projectRoot, "package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    expect(packageJson.scripts?.release).toBe(
      "npm run verify && node scripts/package-release.mjs",
    );
    expect(existsSync(resolve(projectRoot, "INSTALL.md"))).toBe(true);
    expect(existsSync(resolve(projectRoot, "scripts/package-release.mjs"))).toBe(true);
  });
});
