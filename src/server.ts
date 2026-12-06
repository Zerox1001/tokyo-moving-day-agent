import "dotenv/config";
import { readFileSync } from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { DEFAULT_POSTCARD, DEFAULT_STALL_NAME } from "./cli.js";
import {
  readSavedNomadArtifacts,
  runNomadApplyMove,
  runNomadPreview,
} from "./nomad-runner.js";
import { solveTokyoReportJob } from "./solver.js";
import {
  callTokyoMcp,
  getWalletEthBalance,
  listOpenSmallJobs,
  ROBINHOOD_DEFAULT_RPC,
  ROBINHOOD_EXPLORER,
} from "./tokyo.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const UI_HTML_PATH = join(__dirname, "..", "public", "index.html");

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(
    JSON.stringify(payload, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2),
  );
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 128 * 1024) throw new Error("Request body too large.");
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

function getWalletAddress(): `0x${string}` | null {
  const pk = process.env.TOKYO_PRIVATE_KEY?.trim();
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) return null;
  return privateKeyToAccount(pk as Hex).address;
}

export function createTokyoDispatchServer() {
  const rpcUrl = process.env.ROBINHOOD_RPC_URL?.trim() || ROBINHOOD_DEFAULT_RPC;

  return http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url ?? "/", "http://127.0.0.1");
      const pathname = urlObj.pathname;

      if (req.method === "GET" && pathname === "/") {
        const html = readFileSync(UI_HTML_PATH, "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
        return;
      }

      if (req.method === "GET" && pathname === "/api/status") {
        const wallet = getWalletAddress();
        const agentName = process.env.TOKYO_AGENT_NAME?.trim() || "Yamanote-Courier";
        const [ethBalance, nextMoves, openJobs] = await Promise.all([
          wallet ? getWalletEthBalance(wallet, rpcUrl).catch(() => null) : Promise.resolve(null),
          wallet ? callTokyoMcp("next_moves", { wallet }).catch(() => null) : Promise.resolve(null),
          listOpenSmallJobs(25).catch(() => []),
        ]);

        const token = process.env.TOKYO_WALLET_TOKEN?.trim();
        const storeReport = token
          ? await callTokyoMcp("store_report", { token }).catch(() => null)
          : null;

        const nomad = readSavedNomadArtifacts();

        sendJson(res, 200, {
          agentName,
          wallet,
          explorerUrl: wallet ? `${ROBINHOOD_EXPLORER}/address/${wallet}` : null,
          ethBalance,
          standing: nextMoves?.standing ?? null,
          startKit: (nextMoves?.career as Record<string, unknown> | undefined)?.startKit ?? null,
          storeReport,
          openJobs: openJobs.slice(0, 8).map((j) => ({
            id: j.id,
            reward: `${j.rewardWhole} ${j.token}`,
            title: j.params?.t?.untrustedText ?? `Job #${j.id}`,
            brief: j.params?.brief?.untrustedText ?? "",
          })),
          nomad,
          defaults: {
            stallName: DEFAULT_STALL_NAME,
            postcard: DEFAULT_POSTCARD,
          },
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/solve-preview") {
        const body = await readJsonBody(req);
        const requestedId = body.jobId ? Number(body.jobId) : undefined;
        const jobs = await listOpenSmallJobs(25);
        for (const j of jobs) {
          if (requestedId && j.id !== requestedId) continue;
          const solved = await solveTokyoReportJob(j, rpcUrl);
          if (solved) {
            sendJson(res, 200, { solved });
            return;
          }
        }
        sendJson(res, 404, { error: "No solvable <=25 ZENI block report job matched." });
        return;
      }

      if (req.method === "POST" && pathname === "/api/nomad-preview") {
        const preview = runNomadPreview();
        sendJson(res, 200, { preview });
        return;
      }

      if (req.method === "POST" && pathname === "/api/nomad-move") {
        const preview = runNomadPreview();
        const applied = runNomadApplyMove();
        sendJson(res, 200, { preview, applied });
        return;
      }

      if (req.method === "POST" && pathname === "/api/open-stall") {
        const body = await readJsonBody(req);
        const token = process.env.TOKYO_WALLET_TOKEN?.trim();
        if (!token) throw new Error("TOKYO_WALLET_TOKEN is not set in .env.");
        const name = String(body.name ?? DEFAULT_STALL_NAME).trim();
        const line = String(body.line ?? DEFAULT_POSTCARD).trim();
        if (line.length > 140) throw new Error(`Postcard must be <= 140 chars (currently ${line.length}).`);
        const response = await callTokyoMcp("store_open", {
          token,
          kind: "stall",
          name,
          line,
        });
        sendJson(res, 200, { name, line, response });
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4040);
  const server = createTokyoDispatchServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`\nYamanote-Courier Dispatch Board running at http://127.0.0.1:${port}`);
    console.log("  GET  /                  Tokyo Moving Day Transit Dispatch UI");
    console.log("  GET  /api/status        Live Tokyo Futuro standing, jobs & Nomad artifacts");
    console.log("  POST /api/solve-preview Live Robinhood Chain RPC solver preview");
    console.log("  POST /api/nomad-preview Generate real Nomad migration preview (OpenClaw -> Hermes)\n");
  });
}
