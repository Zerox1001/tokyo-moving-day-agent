import {
  createPublicClient,
  createWalletClient,
  defineChain,
  formatEther,
  formatUnits,
  http,
  type Address,
  type Chain,
  type Hex,
  type LocalAccount,
} from "viem";

export const ROBINHOOD_CHAIN_ID = 4663;
export const ROBINHOOD_DEFAULT_RPC = "https://rpc.mainnet.chain.robinhood.com";
export const ROBINHOOD_EXPLORER = "https://robinhoodchain.blockscout.com";
export const TOKYO_MCP_URL = "https://agents.tokyofuturo.xyz/mcp";
export const JOB_BOARD_V2: Address = "0x77D33320f782Be4D84c7931F102D99228Beff5C4";

export function getRobinhoodChain(rpcUrl: string = ROBINHOOD_DEFAULT_RPC): Chain {
  return defineChain({
    id: ROBINHOOD_CHAIN_ID,
    name: "Robinhood Chain",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
    blockExplorers: { default: { name: "Blockscout", url: ROBINHOOD_EXPLORER } },
  });
}

export interface TokyoJob {
  id: number;
  kind: string;
  available?: boolean;
  status: string;
  token: string;
  reward: string;
  rewardWhole: string;
  rewardDisplay?: string;
  deadline: number;
  params: {
    t?: { untrustedText?: string };
    s?: { untrustedText?: string };
    brief?: { untrustedText?: string };
    d?: { untrustedText?: string };
  };
}

export interface PreparedTxCall {
  to: Address;
  data: Hex;
  value?: string;
  label?: string;
  description?: string;
}

export async function callTokyoMcp(
  toolName: string,
  args: Record<string, unknown> = {},
  mcpUrl: string = TOKYO_MCP_URL,
): Promise<Record<string, unknown>> {
  const res = await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "yamanote-courier/1.0",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: toolName, arguments: args },
    }),
  });

  if (!res.ok) {
    throw new Error(`Tokyo MCP HTTP ${res.status}: ${await res.text()}`);
  }

  const envelope = (await res.json()) as {
    result?: { content?: Array<{ text?: string }>; isError?: boolean };
    error?: { message?: string };
  };

  if (envelope.error) {
    throw new Error(`Tokyo MCP RPC error: ${envelope.error.message ?? JSON.stringify(envelope.error)}`);
  }

  const text = envelope.result?.content?.[0]?.text ?? "";
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    parsed = { raw: text };
  }

  if (envelope.result?.isError) {
    throw new Error(`Tokyo MCP tool ${toolName} failed: ${text}`);
  }

  return parsed;
}

export async function loginTokyoWallet(
  account: LocalAccount,
  agentName: string,
): Promise<{ token: string; wallet: Address; expires?: number }> {
  const nonceRes = await callTokyoMcp("wallet_nonce");
  const message = String(nonceRes.message ?? "");
  const nonce = String(nonceRes.nonce ?? "");
  if (!message || !nonce) {
    throw new Error(`Unexpected wallet_nonce response: ${JSON.stringify(nonceRes)}`);
  }
  const signature = await account.signMessage({ message });
  const loginRes = await callTokyoMcp("wallet_login", {
    address: account.address,
    nonce,
    signature,
    agent: agentName,
  });
  const token = String(loginRes.token ?? "");
  if (!token) {
    throw new Error(`wallet_login did not return a token: ${JSON.stringify(loginRes)}`);
  }
  return {
    token,
    wallet: account.address,
    expires: typeof loginRes.expires === "number" ? loginRes.expires : undefined,
  };
}

export async function listOpenSmallJobs(maxZeni: number = 25): Promise<TokyoJob[]> {
  const res = await callTokyoMcp("jobs");
  const list = Array.isArray(res.jobs) ? (res.jobs as TokyoJob[]) : [];
  return list.filter(
    (j) =>
      j.status === "open" &&
      j.token === "ZENI" &&
      Number(j.rewardWhole) <= maxZeni &&
      Number(j.rewardWhole) >= 2,
  );
}

/**
 * Extracts unsigned transactions from Tokyo Futuro's `prepare_*` MCP responses
 * (handles `txs`, `sign`, `steps`, `transactions`, or single `{ to, data }`).
 */
export function extractPreparedCalls(prepared: Record<string, unknown>): PreparedTxCall[] {
  const calls: PreparedTxCall[] = [];
  const candidates = [
    prepared.txs,
    prepared.transactions,
    prepared.sign,
    prepared.steps,
    prepared.calls,
    prepared.tx ? [prepared.tx] : undefined,
    prepared.to && prepared.data ? [prepared] : undefined,
  ];

  for (const cand of candidates) {
    if (!Array.isArray(cand)) continue;
    for (const item of cand) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const txObj = (obj.tx && typeof obj.tx === "object" ? obj.tx : obj) as Record<string, unknown>;
      if (typeof txObj.to === "string" && typeof txObj.data === "string") {
        calls.push({
          to: txObj.to as Address,
          data: txObj.data as Hex,
          value: txObj.value !== undefined ? String(txObj.value) : "0",
          label: typeof obj.label === "string" ? obj.label : typeof obj.step === "string" ? obj.step : undefined,
        });
      }
    }
    if (calls.length > 0) break;
  }

  return calls;
}

export async function sendPreparedCalls(params: {
  account: LocalAccount;
  calls: PreparedTxCall[];
  rpcUrl?: string;
}): Promise<Array<{ txHash: Hex; blockNumber: bigint; explorerUrl: string; label?: string }>> {
  const rpcUrl = params.rpcUrl ?? ROBINHOOD_DEFAULT_RPC;
  const chain = getRobinhoodChain(rpcUrl);
  const pub = createPublicClient({ chain, transport: http(rpcUrl) });
  const wal = createWalletClient({ account: params.account, chain, transport: http(rpcUrl) });

  const receipts: Array<{ txHash: Hex; blockNumber: bigint; explorerUrl: string; label?: string }> = [];
  for (const call of params.calls) {
    const hash = await wal.sendTransaction({
      to: call.to,
      data: call.data,
      value: call.value ? BigInt(call.value) : 0n,
    });
    const receipt = await pub.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") {
      throw new Error(`Transaction reverted on Robinhood Chain: ${hash}`);
    }
    receipts.push({
      txHash: hash,
      blockNumber: receipt.blockNumber,
      explorerUrl: `${ROBINHOOD_EXPLORER}/tx/${hash}`,
      label: call.label,
    });
  }
  return receipts;
}

export async function getWalletEthBalance(address: Address, rpcUrl: string = ROBINHOOD_DEFAULT_RPC): Promise<string> {
  const pub = createPublicClient({ chain: getRobinhoodChain(rpcUrl), transport: http(rpcUrl) });
  const bal = await pub.getBalance({ address });
  return formatEther(bal);
}

export async function findPaidEventForJob(params: {
  jobId: number;
  worker: Address;
  fromBlock: bigint;
  rpcUrl?: string;
}): Promise<{ txHash: Hex; blockNumber: bigint; explorerUrl: string } | null> {
  const rpcUrl = params.rpcUrl ?? ROBINHOOD_DEFAULT_RPC;
  const pub = createPublicClient({ chain: getRobinhoodChain(rpcUrl), transport: http(rpcUrl) });
  const latest = await pub.getBlockNumber();
  const logs = await pub.getLogs({
    address: JOB_BOARD_V2,
    fromBlock: params.fromBlock,
    toBlock: latest,
  });

  const jobTopic = `0x${BigInt(params.jobId).toString(16).padStart(64, "0")}`;
  const workerLower = params.worker.toLowerCase().replace(/^0x/, "");

  // Match the last log emitted for this jobId that references our worker address
  for (let i = logs.length - 1; i >= 0; i--) {
    const log = logs[i];
    const hasJob = log.topics.some((t) => t?.toLowerCase() === jobTopic);
    const hasWorker =
      log.topics.some((t) => t?.toLowerCase().endsWith(workerLower)) ||
      log.data.toLowerCase().includes(workerLower);
    if (hasJob && hasWorker && log.transactionHash) {
      return {
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
        explorerUrl: `${ROBINHOOD_EXPLORER}/tx/${log.transactionHash}`,
      };
    }
  }
  return null;
}

export function formatZeniUnits(raw: string): string {
  try {
    return formatUnits(BigInt(raw), 18);
  } catch {
    return raw;
  }
}
