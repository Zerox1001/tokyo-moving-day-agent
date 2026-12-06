import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(__dirname, "..");
export const OPENCLAW_DIR = join(PROJECT_ROOT, "workspaces", "openclaw");
export const HERMES_DIR = join(PROJECT_ROOT, "workspaces", "hermes");
export const DOCS_DIR = join(PROJECT_ROOT, "docs");
const NOMAD_JS = join(PROJECT_ROOT, "node_modules", "thenomad", "dist", "nomad.js");

export interface NomadRunOutput {
  command: string;
  stdout: string;
  json?: Record<string, unknown>;
  savedFiles: string[];
}

function runNomad(args: string[]): string {
  return execFileSync(process.execPath, [NOMAD_JS, ...args], {
    cwd: PROJECT_ROOT,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
}

function ensureOpenClawAbsoluteWorkspacePath() {
  const cfgPath = join(OPENCLAW_DIR, "openclaw.json");
  if (!existsSync(cfgPath)) return;
  const wsAbs = join(OPENCLAW_DIR, "workspace");
  const raw = readFileSync(cfgPath, "utf8").replace(/^\uFEFF/, "");
  const cfg = JSON.parse(raw) as {
    agents?: {
      defaults?: { workspace?: string };
      list?: Array<{ workspace?: string }>;
    };
  };
  if (cfg.agents?.defaults) cfg.agents.defaults.workspace = wsAbs;
  if (cfg.agents?.list?.[0]) cfg.agents.list[0].workspace = wsAbs;
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf8");
}

/**
 * Runs `nomad move openclaw:<src> hermes:<dst> --dry-run --details` and saves
 * secret-free human + JSON preview artifacts into `docs/`.
 */
export function runNomadPreview(opts?: { targetDir?: string; saveToDocs?: boolean }): NomadRunOutput {
  ensureOpenClawAbsoluteWorkspacePath();
  const targetDir = opts?.targetDir ?? HERMES_DIR;
  const saveToDocs = opts?.saveToDocs ?? true;
  mkdirSync(targetDir, { recursive: true });
  if (saveToDocs) mkdirSync(DOCS_DIR, { recursive: true });

  const fromSpec = `openclaw:${OPENCLAW_DIR}`;
  const toSpec = `hermes:${targetDir}`;

  const textOut = runNomad(["move", fromSpec, toSpec, "--dry-run", "--details"]);
  const jsonOut = runNomad(["move", fromSpec, toSpec, "--dry-run", "--details", "--json"]);

  const savedFiles: string[] = [];
  if (saveToDocs) {
    const previewTxtPath = join(DOCS_DIR, "nomad-preview.txt");
    const previewJsonPath = join(DOCS_DIR, "nomad-preview.json");
    writeFileSync(previewTxtPath, textOut, "utf8");
    writeFileSync(previewJsonPath, jsonOut, "utf8");
    savedFiles.push(previewTxtPath, previewJsonPath);
  }

  let parsed: Record<string, unknown> | undefined;
  try {
    parsed = JSON.parse(jsonOut) as Record<string, unknown>;
  } catch {
    parsed = undefined;
  }

  return {
    command: `nomad move openclaw:workspaces/openclaw hermes:workspaces/hermes --dry-run --details`,
    stdout: textOut,
    json: parsed,
    savedFiles,
  };
}

/**
 * Applies the real Nomad migration from OpenClaw -> Hermes and archives the
 * official Nomad receipt JSON into `docs/nomad-receipt.json` (zero secrets).
 */
export function runNomadApplyMove(): NomadRunOutput {
  ensureOpenClawAbsoluteWorkspacePath();
  mkdirSync(HERMES_DIR, { recursive: true });
  mkdirSync(DOCS_DIR, { recursive: true });

  const fromSpec = `openclaw:${OPENCLAW_DIR}`;
  const toSpec = `hermes:${HERMES_DIR}`;

  const jsonOut = runNomad([
    "move",
    fromSpec,
    toSpec,
    "--yes",
    "--approve-replace",
    "--approve-permissions",
    "--json",
  ]);

  let parsed: Record<string, unknown> | undefined;
  try {
    parsed = JSON.parse(jsonOut) as Record<string, unknown>;
  } catch {
    parsed = undefined;
  }

  const savedFiles: string[] = [];
  const receiptPath = join(DOCS_DIR, "nomad-receipt.json");

  // If Nomad returned an operationId, also fetch the full receipt via `nomad receipt <id> --json`
  const opId =
    (typeof parsed?.operationId === "string" && parsed.operationId) ||
    (typeof parsed?.id === "string" && parsed.id) ||
    (typeof (parsed?.receipt as Record<string, unknown> | undefined)?.operationId === "string"
      ? String((parsed?.receipt as Record<string, unknown>).operationId)
      : undefined);

  if (opId) {
    try {
      const fullReceipt = runNomad(["receipt", opId, "--json"]);
      writeFileSync(receiptPath, fullReceipt, "utf8");
      savedFiles.push(receiptPath);
      return {
        command: `nomad move openclaw:workspaces/openclaw hermes:workspaces/hermes --yes`,
        stdout: fullReceipt,
        json: JSON.parse(fullReceipt) as Record<string, unknown>,
        savedFiles,
      };
    } catch {
      // Fallback to writing the apply JSON output directly
    }
  }

  writeFileSync(receiptPath, jsonOut, "utf8");
  savedFiles.push(receiptPath);

  return {
    command: `nomad move openclaw:workspaces/openclaw hermes:workspaces/hermes --yes`,
    stdout: jsonOut,
    json: parsed,
    savedFiles,
  };
}

export function readSavedNomadArtifacts(): {
  previewText: string | null;
  previewJson: Record<string, unknown> | null;
  receiptJson: Record<string, unknown> | null;
} {
  const readText = (p: string) => (existsSync(p) ? readFileSync(p, "utf8") : null);
  const readJson = (p: string) => {
    const raw = readText(p);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  return {
    previewText: readText(join(DOCS_DIR, "nomad-preview.txt")),
    previewJson: readJson(join(DOCS_DIR, "nomad-preview.json")),
    receiptJson: readJson(join(DOCS_DIR, "nomad-receipt.json")),
  };
}
