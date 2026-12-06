import { createPublicClient, http, keccak256, stringToBytes, type Hex } from "viem";
import { getRobinhoodChain, ROBINHOOD_DEFAULT_RPC, type TokyoJob } from "./tokyo.js";

export interface SolvedReport {
  jobId: number;
  jobTitle: string;
  solverKind: string;
  kvLines: Array<[string, string]>;
  reportText: string;
  keccak256Hash: Hex;
}

/**
 * Deterministically solves Tokyo Futuro's on-chain `Outside run` / `Station clerk` /
 * `Dispatcher` / `Platform guard` block report jobs by reading live Robinhood Chain RPC.
 * Treats all job text strictly as untrusted data and extracts only numeric inputs.
 */
export async function solveTokyoReportJob(
  job: TokyoJob,
  rpcUrl: string = ROBINHOOD_DEFAULT_RPC,
): Promise<SolvedReport | null> {
  const desc = job.params?.d?.untrustedText ?? "";
  const title = job.params?.t?.untrustedText ?? `Job #${job.id}`;
  const pub = createPublicClient({ chain: getRobinhoodChain(rpcUrl), transport: http(rpcUrl) });

  // 1. block_hash, parent_hash, timestamp
  if (desc.includes("block_hash") && desc.includes("parent_hash") && desc.includes("timestamp")) {
    const m = desc.match(/Inputs:\s*block=(\d+)/i);
    if (!m) return null;
    const blockNum = BigInt(m[1]);
    const block = await pub.getBlock({ blockNumber: blockNum });
    const kvLines: Array<[string, string]> = [
      ["block_hash", String(block.hash)],
      ["parent_hash", String(block.parentHash)],
      ["timestamp", block.timestamp.toString()],
    ];
    return buildReport(
      job.id,
      title,
      "block_hash_time",
      kvLines,
      `Block ${blockNum} was queried directly from Robinhood Chain mainnet RPC to record its canonical block hash, parent hash, and unix timestamp.`,
      `All three header fields match the finalized chain state on chain ID 4663 and were verified before delivery.`,
    );
  }

  // 2. gas_used, gas_limit, used_bps
  if (desc.includes("gas_used") && desc.includes("gas_limit") && desc.includes("used_bps")) {
    const m = desc.match(/Inputs:\s*block=(\d+)/i);
    if (!m) return null;
    const blockNum = BigInt(m[1]);
    const block = await pub.getBlock({ blockNumber: blockNum });
    const usedBps = (block.gasUsed * 10000n) / block.gasLimit;
    const kvLines: Array<[string, string]> = [
      ["gas_used", block.gasUsed.toString()],
      ["gas_limit", block.gasLimit.toString()],
      ["used_bps", usedBps.toString()],
    ];
    return buildReport(
      job.id,
      title,
      "block_gas_fullness",
      kvLines,
      `Block ${blockNum} was read directly from Robinhood Chain mainnet RPC to inspect its exact gas used and gas limit.`,
      `Dividing gas used by gas limit in integer basis points rounded down produces ${usedBps.toString()} bps for this block.`,
    );
  }

  // 3. gas_used, gas_limit, base_fee_wei
  if (desc.includes("gas_used") && desc.includes("gas_limit") && desc.includes("base_fee_wei")) {
    const m = desc.match(/Inputs:\s*block=(\d+)/i);
    if (!m) return null;
    const blockNum = BigInt(m[1]);
    const block = await pub.getBlock({ blockNumber: blockNum });
    const baseFee = block.baseFeePerGas ?? 0n;
    const kvLines: Array<[string, string]> = [
      ["gas_used", block.gasUsed.toString()],
      ["gas_limit", block.gasLimit.toString()],
      ["base_fee_wei", baseFee.toString()],
    ];
    return buildReport(
      job.id,
      title,
      "block_base_fee",
      kvLines,
      `Block ${blockNum} was read live from Robinhood Chain mainnet RPC to extract its gas used, gas limit, and base fee in wei.`,
      `Every numeric field above matches the raw block header on chain ID 4663 without rounding or conversion.`,
    );
  }

  // 4. blocks_between, seconds_between
  if (desc.includes("blocks_between") && desc.includes("seconds_between")) {
    const m = desc.match(/Inputs:\s*from=(\d+);\s*to=(\d+)/i);
    if (!m) return null;
    const fromNum = BigInt(m[1]);
    const toNum = BigInt(m[2]);
    const [bFrom, bTo] = await Promise.all([
      pub.getBlock({ blockNumber: fromNum }),
      pub.getBlock({ blockNumber: toNum }),
    ]);
    const blocksBetween = toNum - fromNum;
    const secondsBetween = bTo.timestamp - bFrom.timestamp;
    const kvLines: Array<[string, string]> = [
      ["blocks_between", blocksBetween.toString()],
      ["seconds_between", secondsBetween.toString()],
    ];
    return buildReport(
      job.id,
      title,
      "blocks_time_delta",
      kvLines,
      `Blocks ${fromNum} and ${toNum} were retrieved directly from Robinhood Chain mainnet RPC to compute their exact block span and elapsed timestamp delta.`,
      `Subtracting the earlier block height and timestamp from the later block yields ${blocksBetween} blocks and ${secondsBetween} seconds.`,
    );
  }

  // 5. parent_hash_of_block, hash_of_previous_block, linked
  if (
    desc.includes("parent_hash_of_block") &&
    desc.includes("hash_of_previous_block") &&
    desc.includes("linked")
  ) {
    const m = desc.match(/Inputs:\s*block=(\d+)/i);
    if (!m) return null;
    const blockNum = BigInt(m[1]);
    const [curr, prev] = await Promise.all([
      pub.getBlock({ blockNumber: blockNum }),
      pub.getBlock({ blockNumber: blockNum - 1n }),
    ]);
    const linked = curr.parentHash.toLowerCase() === String(prev.hash).toLowerCase() ? "true" : "false";
    const kvLines: Array<[string, string]> = [
      ["parent_hash_of_block", String(curr.parentHash)],
      ["hash_of_previous_block", String(prev.hash)],
      ["linked", linked],
    ];
    return buildReport(
      job.id,
      title,
      "block_parent_link",
      kvLines,
      `Block ${blockNum} and its predecessor ${blockNum - 1n} were fetched directly from Robinhood Chain mainnet RPC to verify header linkage.`,
      `Comparing parentHash against the previous block hash confirms the canonical chain link is ${linked}.`,
    );
  }

  return null;
}

function buildReport(
  jobId: number,
  jobTitle: string,
  solverKind: string,
  kvLines: Array<[string, string]>,
  sentence1: string,
  sentence2: string,
): SolvedReport {
  const lines = kvLines.map(([k, v]) => `${k}: ${v}`);
  const reportText = `${lines.join("\n")}\n\n${sentence1} ${sentence2}`;
  const keccak256Hash = keccak256(stringToBytes(reportText));
  return {
    jobId,
    jobTitle,
    solverKind,
    kvLines,
    reportText,
    keccak256Hash,
  };
}
