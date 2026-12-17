import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

interface Manifest {
  id: string;
  name: string;
  version: string;
  minAppVersion: string;
  description: string;
  author: string;
  isDesktopOnly: boolean;
}

const projectRoot = process.cwd();
const manifest = JSON.parse(
  readFileSync(resolve(projectRoot, "manifest.json"), "utf8"),
) as Manifest;
const packageJson = JSON.parse(
  readFileSync(resolve(projectRoot, "package.json"), "utf8"),
) as { name: string; version: string; private: boolean };
const versions = JSON.parse(
  readFileSync(resolve(projectRoot, "versions.json"), "utf8"),
) as Record<string, string>;

function compareVersions(left: string, right: string): number {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);

  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

describe("Obsidian plugin identity", () => {
  it("uses the approved plugin ID and desktop-only scope", () => {
    expect(manifest.id).toBe("wordharvest");
    expect(manifest.name).toBe("WordHarvest");
    expect(packageJson.name).toBe("wordharvest");
    expect(manifest.isDesktopOnly).toBe(true);
  });

  it("targets an API baseline supported by the installed Obsidian 1.15.1", () => {
    expect(manifest.minAppVersion).toBe("1.11.4");
    expect(compareVersions("1.15.1", manifest.minAppVersion)).toBeGreaterThanOrEqual(0);
  });

  it("keeps manifest, package, and versions metadata in sync", () => {
    expect(manifest.version).toBe(packageJson.version);
    expect(versions[manifest.version]).toBe(manifest.minAppVersion);
    expect(packageJson.private).toBe(true);
  });
});
