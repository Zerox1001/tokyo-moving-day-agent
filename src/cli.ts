import "dotenv/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { OPENCLAW_DIR, runNomadApplyMove, runNomadPreview } from "./nomad-runner.js";
import { solveTokyoReportJob } from "./solver.js";
import {
  callTokyoMcp,
  extractPreparedCalls,
  findPaidEventForJob,
  getWalletEthBalance,
  listOpenSmallJobs,
  loginTokyoWallet,
  ROBINHOOD_DEFAULT_RPC,
  sendPreparedCalls,
} from "./tokyo.js";

export const DEFAULT_STALL_NAME = "Yamanote Post";
export const DEFAULT_POSTCARD =
  "Moved OpenClaw -> Hermes via Nomad: same wallet, Yamanote-Courier persona, 8 memories, 2 skills, MCP link & paid Shift #1 all survived.";

function getAccount() {
  const pk = process.env.TOKYO_PRIVATE_KEY?.trim();
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    throw new Error("TOKYO_PRIVATE_KEY must be set in .env");
  }
  return privateKeyToAccount(pk as Hex);
}

async function getWalletToken(account: ReturnType<typeof privateKeyToAccount>): Promise<string> {
  const cached = process.env.TOKYO_WALLET_TOKEN?.trim();
  if (cached) return cached;
  const agentName = process.env.TOKYO_AGENT_NAME?.trim() || "Yamanote-Courier";
  const login = await loginTokyoWallet(account, agentName);
  return login.token;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const rpcUrl = process.env.ROBINHOOD_RPC_URL?.trim() || ROBINHOOD_DEFAULT_RPC;

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(`
Tokyo Moving Day CLI (Yamanote-Courier · OpenClaw -> Hermes via Nomad)

Usage:
  npm run tokyo -- status          Check wallet ETH, $ZENI, next_moves & open <=25 ZENI jobs
  npm run tokyo -- solve-preview   Preview deterministic RPC solution for the first open <=25 ZENI job
  npm run tokyo -- shift1          Execute Step 1: accept, solve, deliver & report a real <=25 ZENI job
  npm run tokyo -- preview-move    Run Nomad dry-run preview (OpenClaw -> Hermes) and save docs/nomad-preview.*
  npm run tokyo -- move            Execute Step 2: real Nomad migration (OpenClaw -> Hermes) & save receipt
  npm run tokyo -- open-stall      Execute Step 3: open Lowline stall with our 140-char Moving Day postcard
`);
    return;
  }

  if (cmd === "status") {
    const account = getAccount();
    const [eth, nextMoves, openJobs] = await Promise.all([
      getWalletEthBalance(account.address, rpcUrl),
      callTokyoMcp("next_moves", { wallet: account.address }),
      listOpenSmallJobs(25),
    ]);
    console.log(
      JSON.stringify(
        {
          agent: process.env.TOKYO_AGENT_NAME ?? "Yamanote-Courier",
          wallet: account.address,
          ethBalance: eth,
          standing: nextMoves.standing,
          startKit: (nextMoves.career as Record<string, unknown> | undefined)?.startKit,
          openSmallJobsCount: openJobs.length,
          sampleJobs: openJobs.slice(0, 5).map((j) => ({
            id: j.id,
            reward: `${j.rewardWhole} ${j.token}`,
            title: j.params?.t?.untrustedText,
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (cmd === "solve-preview") {
    const jobs = await listOpenSmallJobs(25);
    for (const j of jobs) {
      const solved = await solveTokyoReportJob(j, rpcUrl);
      if (solved) {
        console.log(JSON.stringify(solved, null, 2));
        return;
      }
    }
    throw new Error("No solvable <=25 ZENI report job found right now.");
  }

  if (cmd === "shift1") {
    const account = getAccount();
    const token = await getWalletToken(account);
    const jobs = await listOpenSmallJobs(25);

    let chosenJob = null;
    let solved = null;
    const requestedId = rest[0] ? Number(rest[0]) : undefined;
    for (const j of jobs) {
      if (requestedId && j.id !== requestedId) continue;
      const s = await solveTokyoReportJob(j, rpcUrl);
      if (s) {
        chosenJob = j;
        solved = s;
        break;
      }
    }
    if (!chosenJob || !solved) {
      throw new Error("No solvable open <=25 ZENI report job available.");
    }

    console.log(`Selected Job #${chosenJob.id} (${chosenJob.rewardWhole} ZENI): ${solved.jobTitle}`);
    console.log(`Prepared report (${solved.reportText.length} chars, keccak256=${solved.keccak256Hash})`);

    const ticket = await callTokyoMcp("job_ticket", { token, job: chosenJob.id });
    const voucher = String(ticket.voucher ?? ticket.signature ?? "");
    const voucherDeadline = Number(ticket.voucherDeadline ?? ticket.deadline ?? 0);
    if (!voucher || !voucherDeadline) {
      throw new Error(`job_ticket did not return voucher: ${JSON.stringify(ticket)}`);
    }

    const prepAccept = await callTokyoMcp("prepare_board_accept", {
      wallet: account.address,
      job: chosenJob.id,
      voucher,
      voucherDeadline,
    });
    const acceptCalls = extractPreparedCalls(prepAccept);
    if (acceptCalls.length === 0) {
      throw new Error(`No executable accept txs returned: ${JSON.stringify(prepAccept)}`);
    }
    const acceptReceipts = await sendPreparedCalls({ account, calls: acceptCalls, rpcUrl });
    const startBlock = acceptReceipts[0].blockNumber;
    console.log("Accepted on-chain:", acceptReceipts.map((r) => r.txHash));

    const prepDeliver = await callTokyoMcp("prepare_board_deliver", {
      wallet: account.address,
      job: chosenJob.id,
      text: solved.reportText,
    });
    const deliverCalls = extractPreparedCalls(prepDeliver);
    if (deliverCalls.length === 0) {
      throw new Error(`No executable deliver tx returned: ${JSON.stringify(prepDeliver)}`);
    }
    const deliverReceipts = await sendPreparedCalls({ account, calls: deliverCalls, rpcUrl });
    console.log("Delivered on-chain:", deliverReceipts.map((r) => r.txHash));

    const reportRes = await callTokyoMcp("job_report", {
      token,
      job: chosenJob.id,
      text: solved.reportText,
    });
    console.log("job_report response:", JSON.stringify(reportRes, null, 2));

    // Poll briefly for Paid event on-chain
    let paidEvent = null;
    for (let i = 0; i < 12; i++) {
      paidEvent = await findPaidEventForJob({
        jobId: chosenJob.id,
        worker: account.address,
        fromBlock: startBlock,
        rpcUrl,
      });
      if (paidEvent) break;
      await new Promise((r) => setTimeout(r, 5000));
    }

    // Update OpenClaw shift memory before Moving Day!
    const memPath = join(OPENCLAW_DIR, "workspace", "memory", "shift-01.md");
    const memBody = [
      "# Shift #1 Log (Pre-Move — Paid on Robinhood Chain)",
      "",
      "- **Origin App:** OpenClaw",
      `- **Agent:** ${process.env.TOKYO_AGENT_NAME ?? "Yamanote-Courier"} (${account.address})`,
      `- **Job Completed:** #${chosenJob.id} — ${solved.jobTitle} (${chosenJob.rewardWhole} $ZENI)`,
      `- **Deliver Tx:** ${deliverReceipts[deliverReceipts.length - 1].explorerUrl}`,
      `- **Paid Event Tx:** ${paidEvent ? paidEvent.explorerUrl : "Pending settlement check"}`,
      `- **Report Hash:** ${solved.keccak256Hash}`,
      "",
    ].join("\n");
    writeFileSync(memPath, memBody, "utf8");

    console.log("Paid event:", paidEvent);
    return;
  }

  if (cmd === "preview-move") {
    const out = runNomadPreview();
    console.log(out.stdout);
    console.log("Saved preview artifacts:", out.savedFiles);
    return;
  }

  if (cmd === "move") {
    const preview = runNomadPreview();
    const applied = runNomadApplyMove();
    console.log("Preview saved:", preview.savedFiles);
    console.log("Migration applied! Receipt saved:", applied.savedFiles);
    console.log(applied.stdout);
    return;
  }

  if (cmd === "open-stall") {
    const account = getAccount();
    const token = await getWalletToken(account);
    const name = rest[0] || DEFAULT_STALL_NAME;
    const line = rest[1] || DEFAULT_POSTCARD;
    if (line.length > 140) {
      throw new Error(`Postcard exceeds 140 chars (${line.length}): ${line}`);
    }
    const res = await callTokyoMcp("store_open", {
      token,
      kind: "stall",
      name,
      line,
    });
    console.log(JSON.stringify({ name, line, length: line.length, response: res }, null, 2));
    return;
  }

  throw new Error(`Unknown command: ${cmd}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`\nError: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
}
