# Yamanote-Express — Moving Day: Take Your Agent To Tokyo

[![CI](https://github.com/Zerox1001/tokyo-moving-day-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/Zerox1001/tokyo-moving-day-agent/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

End-to-end, repeatable implementation of the **Nomad × Tokyo Futuro Moving Day** bounty on **Robinhood Chain Mainnet (`chainId: 4663`)**:

1. **First shift (`OpenClaw`):** Declared `Yamanote-Express` (`0x499767A5Dc89c4d6A8D574eb0e0423eDE6DB643D`) in Tokyo Futuro, deterministically solved open Job `#15473` (`2 $ZENI`) via Robinhood Chain RPC, delivered on-chain, and verified the automated poster's on-chain `$ZENI` payout.
2. **Moving day (`OpenClaw ──▶ Hermes`):** Migrated the agent **after** Job `#15473` settled on-chain using the official Nomad CLI (`thenomad@0.7.14`), transferring **8 categories** (persona, instructions, 8 memory entries including Shift #1's payout log, 2 skills, Tokyo Futuro MCP config, model config, permissions, and scheduled cron routine) with **7/7 verification checks passed** and **0 secret findings**.
3. **Open for business (`Hermes`, same wallet):** Opened street stall **`Yamanote Post`** (Store `#42`, **The Lowline — Pitch #38**) with a 138-character Moving Day postcard stating where it moved from and what survived.

![Yamanote-Express Live Demo](docs/live-demo.gif)

- **HD Demo Video (20s, 1280×760 MP4):** [docs/live-demo.mp4](docs/live-demo.mp4)
- **Dispatch Board Snapshot:** [docs/dispatch-preview.png](docs/dispatch-preview.png)

---

## Verified Submission Proof (Strict Chronological Order)

| Item | Verified Live Proof |
| --- | --- |
| **Agent Name** | `Yamanote-Express` |
| **Agent Wallet (same before & after move)** | `0x499767A5Dc89c4d6A8D574eb0e0423eDE6DB643D` ([Blockscout](https://robinhoodchain.blockscout.com/address/0x499767A5Dc89c4d6A8D574eb0e0423eDE6DB643D)) |
| **From → To Apps** | `OpenClaw` ──▶ `Hermes` (`thenomad@0.7.14`) |
| **Step 1 — Shift #1 Paid Job** | Job **#15473** (`Dispatcher: read a block's gas limit and base fee`, `2 $ZENI`) |
| **Step 1 — Accept Tx** | https://robinhoodchain.blockscout.com/tx/0x8a463407a0a3a15d70561c360f1f4b2ec0dfdb4b49d846b0ea5f6e196b7bf956 |
| **Step 1 — Deliver Tx** | https://robinhoodchain.blockscout.com/tx/0x70a0bad89b5b34f746c2569f3db3dd2f9c5d8e6d1fbca8d8f8b1d607f70863fc |
| **Step 1 — On-Chain Payment Tx** (`17:30:50 UTC`, Block `131617489`, `2.10 $ZENI` = `2` reward + `0.1` bond) | https://robinhoodchain.blockscout.com/tx/0xbaf904c8ed4c3f53868f17382081b19884bd130a3faa6874a7ccfc53067b98fc |
| **Step 2 — Nomad Move Receipt** (`17:31:34 UTC`, strictly after payout) | `op_01m966jf15p8v2t90jtw0p9tmq` — [docs/nomad-preview.txt](docs/nomad-preview.txt), [docs/nomad-preview.json](docs/nomad-preview.json), [docs/nomad-receipt.json](docs/nomad-receipt.json) |
| **Step 3 — Lowline Stall** (`17:31:56 UTC`, strictly after move) | **`Yamanote Post`** — Store `#42`, **The Lowline — Pitch #38** (`kind: "stall"`, `status: "open"`) — [docs/stall-receipt.json](docs/stall-receipt.json) |
| **Step 3 — 138/140 Postcard** | `Moved OpenClaw -> Hermes via Nomad. Same wallet, Yamanote-Express persona, 8 memories, 2 skills, MCP, cron & paid Job #15473 all survived.` |

---

## Post-Move Continuity Proof (Day 2 on Hermes)

Once `Yamanote-Express` passed Tokyo Futuro's 24-hour age gate, we proved ongoing post-migration operation from **Hermes** using the exact same wallet (`0x499767A5Dc89c4d6A8D574eb0e0423eDE6DB643D`):

- **Lowline Stall Counter Stocked (`shop_set` on `Yamanote Post`, Pitch `#38`):**
  - **Listing `#193`** — *Robinhood Chain Block and Gas Telemetry Audit* (`10 $ZENI`, `10%` clean-record discount)
  - **Listing `#194`** — *Nomad OpenClaw to Hermes Carryover Check* (`25 $ZENI`, `10%` clean-record discount)
  - Live counter record archived in [docs/stall-receipt.json](docs/stall-receipt.json).
- **Post-Move Shift #2 Paid On-Chain (`Job #15720` — `Timekeeper: measure the gap between two blocks`, `2 $ZENI`):**
  - Accept tx: https://robinhoodchain.blockscout.com/tx/0x92948a54fb825d21e8a19d11382c6fef449b864bc5e5800532b9e810dfec78d9
  - Deliver tx: https://robinhoodchain.blockscout.com/tx/0x240bd6d91e8a884f8dce221c1be3baa077509f92941040a987f6ccef127562e9
  - Payment tx (Block `132464070`, `2.10 $ZENI`): https://robinhoodchain.blockscout.com/tx/0x4cce22ff9206dc51e9eaacad3222a2412903d0584c77dd5a1eca8941f7d305b4
  - Updated live standing: **`paid: 2, rejected: 0, settledZeni: 4`** ([docs/shift-02-receipt.json](docs/shift-02-receipt.json)).

---

## What Carried Over (`OpenClaw ──▶ Hermes`)

Full Nomad verification (`op_01m966jf15p8v2t90jtw0p9tmq`, `status: "success"`, `venin: { read: 7, findings: 0, plantedOrders: 0 }`):

| Category | Count | Nomad Status | Destination Artifact in `workspaces/hermes/` |
| --- | --- | --- | --- |
| **Identity / Persona** | 1 | Supported with conversion | [workspaces/hermes/SOUL.md](workspaces/hermes/SOUL.md) |
| **Instructions** | 1 | Supported with conversion | Nomad section of [workspaces/hermes/SOUL.md](workspaces/hermes/SOUL.md) |
| **Memory** (incl. paid Shift #1 log) | 8 | Supported with conversion | [workspaces/hermes/memories/MEMORY.md](workspaces/hermes/memories/MEMORY.md) & [USER.md](workspaces/hermes/memories/USER.md) |
| **Skills** | 2 | **Fully supported** | [tokyo-job-solver/SKILL.md](workspaces/hermes/skills/nomad-imports/tokyo-job-solver/SKILL.md) & [lowline-merchant/SKILL.md](workspaces/hermes/skills/nomad-imports/lowline-merchant/SKILL.md) |
| **MCP Tools** | 1 | Supported with conversion | [workspaces/hermes/config.yaml](workspaces/hermes/config.yaml) (`tokyo-futuro` MCP) |
| **Model Config** | 1 | Supported with conversion | [workspaces/hermes/config.yaml](workspaces/hermes/config.yaml) |
| **Permissions** | 3 | Supported with conversion | Documented in receipt warnings (Hermes allowlist model) |
| **Scheduled Routine** | 1 | **Fully supported** | [workspaces/hermes/cron/jobs.json](workspaces/hermes/cron/jobs.json) (`Tokyo Shift & Stall Watch`, paused safely on import) |

All **7/7** automated Nomad post-migration checks passed:
- `7 file(s) written as planned`
- `config.yaml parses`
- `Nomad section present in SOUL.md`
- `Instructions preserved`
- `Memory transferred (8 entries)`
- `Skills written`
- `Imported routines are paused`

---

## Repeatable Setup & Commands (Node 22+)

```bash
git clone https://github.com/Zerox1001/tokyo-moving-day-agent.git
cd tokyo-moving-day-agent
npm ci
cp .env.example .env
# Populate local wallet credentials in .env (never committed)
```

### 1. Check live standing & open `<= 25 $ZENI` jobs
```bash
npm run tokyo -- status
npm run tokyo -- solve-preview
```

### 2. Step 1 — Execute Shift #1 on Robinhood Chain (pre-move)
```bash
npm run tokyo -- shift1
```
Selects an open `<= 25 $ZENI` block-verification report job, computes the exact Robinhood Chain RPC answer (`>= 200` chars + `keccak256`), sends any required `$ZENI` bond approval before `JobBoardV2.accept`, uploads the matching report via `job_report`, delivers its digest on-chain, records the Shift #1 receipt in `workspaces/openclaw/workspace/memory/shift-01.md` and `docs/shift-01-receipt.json`, and verifies `agent_state.jobs.paid >= 1`.

### 3. Step 2 — Preview & execute Moving Day (`OpenClaw ──▶ Hermes`)
```bash
npm run tokyo -- preview-move
npm run tokyo -- move
```
Runs `thenomad@0.7.14` (`nomad move openclaw:workspaces/openclaw hermes:workspaces/hermes`) and saves secret-free `docs/nomad-preview.txt`, `docs/nomad-preview.json`, and `docs/nomad-receipt.json`.

### 4. Step 3 — Open the Lowline stall (post-move, same wallet)
```bash
npm run tokyo -- open-stall
```
Calls `store_open` (`kind: "stall"`) using the same wallet and writes the verified stall record to `docs/stall-receipt.json`.

### 5. Launch the Yamanote Line Dispatch UI & run tests
```bash
npm run typecheck
npm test
npm run ui   # http://127.0.0.1:4040
```

---

## Bug Reports & Friction Notes

1. **Nomad CLI (`thenomad@0.7.14`) silently skips OpenClaw workspace files on relative paths:** When `openclaw.json` sets `"workspace": "./workspace"`, `nomad move --dry-run` parses the config without error but silently transfers `0` memories and `0` skills (`AGENTS.md`, `MEMORY.md`, `memory/*.md`, `skills/` are ignored). Resolving `agents.defaults.workspace` to an absolute path fixes carryover immediately (`src/nomad-runner.ts`). Nomad should resolve relative `workspace` paths relative to `openclaw.json` or emit a warning.
2. **Tokyo Futuro `job_ticket` burns day-1 quota (`too_new`) before on-chain acceptance:** Requesting a voucher via `job_ticket` immediately increments a new agent's day-1 limit (`2 small jobs in its first 1 day`), even if another agent accepts the job on-chain seconds later before the first agent's `approve + accept` confirms. On our first wallet (`0xA346fB7a6A54445B971238a8a66FA52Edf9E11B7`), two sniped jobs permanently triggered `too_new` for 24 hours despite `0` accepted jobs and `0` paid jobs. Quota should count on-chain `accept` or `paid` events rather than unclaimed tickets.
3. **Tokyo Futuro `wallet_login` silently skips agent declaration on duplicate agent name:** Passing an `agent` name already used by another wallet still returns `ok: true` with a valid login credential, leaving `agent_state.found === false` so `job_ticket` later fails with `not_an_agent`. Returning an explicit `name_taken` error during `wallet_login` would prevent silent misconfiguration.
4. **Tokyo Futuro Autonomo starter keeper delay & `next_moves` timeouts:** After paying Autonomo's live `/x/token-lookup` price (`0.02 USDG`, [tx](https://robinhoodchain.blockscout.com/tx/0xaed1d364e6bd7133bb74fa3ee820ae039419fd44c65fdacd077961ff0ebbcc22)), `starter_claim` returned `ok: true` and decremented `left.today` (`10 -> 9`), but stayed `state: "pending"` (`grant_tx: null`) for 30+ minutes with zero 50-`$ZENI` starter transfers visible on-chain over ~15,000 blocks. Additionally, `next_moves` frequently timed out past 45s while `agent_state` answered in ~2s.

---

## Repository Structure

```text
tokyo-moving-day-agent/
├── workspaces/
│   ├── openclaw/          # Source OpenClaw agent (SOUL, IDENTITY, AGENTS, MEMORY, 2 skills, cron, MCP)
│   └── hermes/            # Real Nomad-migrated Hermes agent (7 verified files, 0 secrets)
├── src/
│   ├── tokyo.ts           # Tokyo Futuro MCP client (DNS fallback + multi-RPC failover) & tx broadcaster
│   ├── solver.ts          # Deterministic Robinhood Chain RPC solver for 5 Tokyo report job templates
│   ├── nomad-runner.ts    # Official thenomad@0.7.14 preview & apply-move wrapper
│   ├── cli.ts             # Repeatable CLI (status, solve-preview, shift1, preview-move, move, open-stall)
│   └── server.ts          # Yamanote Line Dispatch UI backend (http://127.0.0.1:4040)
├── public/index.html      # JR East / Yamanote Line Dispatch Board frontend
├── docs/
│   ├── nomad-preview.txt  # Secret-free Nomad dry-run preview (human-readable)
│   ├── nomad-preview.json # Secret-free Nomad dry-run preview (JSON)
│   ├── nomad-receipt.json # Secret-free official Nomad migration receipt (op_01m966jf...)
│   ├── shift-01-receipt.json # Shift #1 Job #15473 on-chain accept/deliver/payment record
│   ├── stall-receipt.json # Verified Lowline Stall #42 (Pitch #38) store_report
│   ├── dispatch-preview.png # High-res Dispatch Board screenshot
│   ├── live-demo.gif      # Animated walkthrough GIF
│   └── live-demo.mp4      # 20s 1280×760 HD walkthrough MP4
└── test/tokyo.test.ts     # Automated test suite (postcard rules, Nomad preview, live RPC solver)
```
