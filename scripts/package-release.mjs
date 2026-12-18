import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fail = (message) => {
  console.error(`Release check failed: ${message}`);
  process.exit(1);
};
const readJson = (relativePath) =>
  JSON.parse(readFileSync(join(projectRoot, relativePath), "utf8"));
const sha256 = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");

const manifest = readJson("manifest.json");
const packageJson = readJson("package.json");
const versions = readJson("versions.json");

if (manifest.id !== "wordharvest" || manifest.name !== "WordHarvest") {
  fail("manifest identity must be wordharvest / WordHarvest");
}
if (packageJson.name !== "wordharvest" || packageJson.private !== true) {
  fail("package must be private and named wordharvest");
}
if (manifest.version !== packageJson.version) {
  fail("manifest and package versions differ");
}
if (versions[manifest.version] !== manifest.minAppVersion) {
  fail("versions.json does not map this version to manifest.minAppVersion");
}
if (manifest.isDesktopOnly !== true) {
  fail("the approved scope is desktop-only");
}

const requiredFiles = [
  "main.js",
  "manifest.json",
  "styles.css",
  "README.md",
  "INSTALL.md",
];
for (const file of requiredFiles) {
  if (!existsSync(join(projectRoot, file))) {
    fail(`required release input is missing: ${file}`);
  }
}

const mainBundle = readFileSync(join(projectRoot, "main.js"), "utf8");
const forbiddenInBundle = [
  "setMockProviderForTesting",
  "MockWordProvider",
  "mock-local-key",
  "local-mock",
  "sk-dummy",
  "mock-openai-server",
  "test-vault",
];
for (const marker of forbiddenInBundle) {
  if (mainBundle.includes(marker)) {
    fail(`production bundle contains a test/mock marker: ${marker}`);
  }
}
if (!mainBundle.includes("wordharvest-query")) {
  fail("production bundle is missing the expected WordHarvest query view");
}

const packageFiles = [
  "main.js",
  "manifest.json",
  "styles.css",
  "README.md",
  "INSTALL.md",
];
for (const file of packageFiles) {
  const content = readFileSync(join(projectRoot, file), "utf8");
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/u.test(content)) {
    fail(`private key material found in ${file}`);
  }
  if (/\bsk-[A-Za-z0-9_-]{20,}\b/u.test(content)) {
    fail(`secret-like API key found in ${file}`);
  }
}

const releaseRoot = join(projectRoot, "release");
const versionDir = join(releaseRoot, `wordharvest-${manifest.version}`);
const pluginDir = join(versionDir, "wordharvest");
if (!versionDir.startsWith(releaseRoot + "\\")) {
  fail("unsafe release directory resolution");
}
rmSync(versionDir, { recursive: true, force: true });
mkdirSync(pluginDir, { recursive: true });
for (const file of packageFiles) {
  copyFileSync(join(projectRoot, file), join(pluginDir, file));
}

const checksumLines = packageFiles.map(
  (file) => `${sha256(join(pluginDir, file))}  wordharvest/${file}`,
);
writeFileSync(
  join(versionDir, "SHA256SUMS.txt"),
  checksumLines.join("\n") + "\n",
  "utf8",
);

const zipPath = join(releaseRoot, `wordharvest-${manifest.version}.zip`);
if (existsSync(zipPath)) {
  rmSync(zipPath, { force: true });
}
const psQuote = (value) => "'" + value.replaceAll("'", "''") + "'";
const compress = spawnSync(
  "powershell.exe",
  [
    "-NoLogo",
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    `Compress-Archive -LiteralPath ${psQuote(pluginDir)} -DestinationPath ${psQuote(zipPath)} -CompressionLevel Optimal -Force`,
  ],
  { encoding: "utf8" },
);
if (compress.status !== 0 || !existsSync(zipPath)) {
  fail(`zip creation failed: ${compress.stderr || compress.stdout}`);
}

const verifyDir = join(releaseRoot, ".verify-unpacked");
rmSync(verifyDir, { recursive: true, force: true });
const expand = spawnSync(
  "powershell.exe",
  [
    "-NoLogo",
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    `Expand-Archive -LiteralPath ${psQuote(zipPath)} -DestinationPath ${psQuote(verifyDir)} -Force`,
  ],
  { encoding: "utf8" },
);
if (expand.status !== 0) {
  fail(`zip verification failed: ${expand.stderr || expand.stdout}`);
}
const unpackedPlugin = join(verifyDir, "wordharvest");
const unpackedFiles = readdirSync(unpackedPlugin).sort();
if (
  JSON.stringify(unpackedFiles) !==
  JSON.stringify([...packageFiles].sort())
) {
  fail("zip does not contain exactly the expected plugin files");
}
for (const file of packageFiles) {
  if (sha256(join(unpackedPlugin, file)) !== sha256(join(pluginDir, file))) {
    fail(`zip content differs from staged file: ${file}`);
  }
}
rmSync(verifyDir, { recursive: true, force: true });

const zipChecksum = `${sha256(zipPath)}  ${zipPath.split("\\").at(-1)}\n`;
writeFileSync(`${zipPath}.sha256`, zipChecksum, "utf8");

console.log(
  JSON.stringify(
    {
      release: `wordharvest-${manifest.version}`,
      zip: zipPath,
      zipBytes: statSync(zipPath).size,
      zipSha256: sha256(zipPath),
      files: packageFiles,
    },
    null,
    2,
  ),
);
