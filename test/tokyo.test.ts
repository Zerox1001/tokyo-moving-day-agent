import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { DEFAULT_POSTCARD, DEFAULT_STALL_NAME } from "../src/cli.js";
import { runNomadPreview } from "../src/nomad-runner.js";
import { solveTokyoReportJob } from "../src/solver.js";
import { listOpenSmallJobs } from "../src/tokyo.js";

test("default Lowline stall name and postcard meet Tokyo Futuro length rules", () => {
  assert.ok(DEFAULT_STALL_NAME.length >= 3 && DEFAULT_STALL_NAME.length <= 30);
  assert.ok(DEFAULT_POSTCARD.length >= 40 && DEFAULT_POSTCARD.length <= 140);
  assert.ok(DEFAULT_POSTCARD.includes("OpenClaw"));
  assert.ok(DEFAULT_POSTCARD.includes("Hermes"));
});

test("Nomad dry-run preview transfers persona, instructions, memories, skills, MCP tool & routine", () => {
  const scratchTarget = mkdtempSync(join(tmpdir(), "nomad-hermes-preview-"));
  try {
    const preview = runNomadPreview({ targetDir: scratchTarget, saveToDocs: false });
    assert.ok(preview.stdout.includes("Yamanote-Express"));
    assert.ok(preview.stdout.includes("Hermes Agent"));
    assert.ok(preview.stdout.includes("7 new"));
    assert.ok(preview.stdout.includes("Workflows"));
    assert.ok(preview.stdout.includes("Skills") || preview.stdout.includes("2 skills"));
  } finally {
    rmSync(scratchTarget, { recursive: true, force: true });
  }
});

test("solveTokyoReportJob solves a live <=25 ZENI Robinhood Chain job deterministically", async () => {
  const jobs = await listOpenSmallJobs(25);
  assert.ok(jobs.length > 0, "Expected at least one open <=25 ZENI job on Tokyo Futuro");

  let solved = null;
  for (const j of jobs) {
    solved = await solveTokyoReportJob(j);
    if (solved) break;
  }
  assert.ok(solved, "Expected to deterministically solve at least one open <=25 ZENI job");
  assert.ok(solved.reportText.length >= 200, "Report must be >= 200 chars for Tokyo Futuro Worker");
  assert.match(solved.keccak256Hash, /^0x[0-9a-f]{64}$/);
});
