# BUILD_LOG — btc-race-24h-20261201-1800b

Built 2 Dec 2026, ~04:50–05:00 WIB, in one session, from the kit at
`~/workspace/makefun/btc-race-24h-20261201-1800-kit/`. Kit was moved out of
the repo workdir to its sibling before building so the ~50 MB kit never
enters the commit. No code was copied from any earlier btc-race build; the
bot was written fresh in this session. The only byte-identical copy from
the kit is `vendor/makefun-bars.ts` (the SDK shim).

## Strategy

Dip-ladder trend rider, long only, $1,000 paper, cbBTC/USDC 1-minute bars.

- Rolling 60-bar high of closes. Flat and the close ≥ 40 bps below that
  high → buy slice 1 = 50% of equity. Slice 2 (30%) needs a 70 bps dip,
  slice 3 (20%) a 110 bps dip, each ≥ 2 bars after the previous slice.
- Exit the whole position on: take-profit +130 bps mark profit above
  average cost (cost includes buy fees); hard stop −120 bps; trailing stop
  90 bps off the peak close since entry, armed only once +30 bps in
  profit; max-hold exit after 360 bars, only once in profit.
- 15-bar cooldown after any exit; no new entries in the last 150 bars.
- Max slippage 150 bps (buys) / 250 bps (sells). All arithmetic integer
  `bigint`; no clock, no environment, no randomness — deterministic.

## Parameter search

An offline Python replica of the harness fill model (exact integer math
from `sim/bars/engine.ts`: 4 bps fee, 2 bps slippage, constant-product
impact against the fill bar's open depth) was used to sweep parameters on
the frozen dev window, then the winner was verified with the kit's real
`grade-local`. The replica matched the real grader to the last micro-USDC.

Sweep highlights (dev window, full 1,440 bars):

| Config | Net PnL | Trades | Max DD |
| --- | --- | --- | --- |
| Default (30/30/40, TP 90, trail 60) | +$6.82 | 13 | 0.88% |
| Even 30/30/40, TP 130, trail 90 | +$15.41 | 10 | 0.59% |
| **Front-loaded 50/30/20, TP 130, trail 90** | **+$24.51** | **10** | **0.97%** |
| Front-loaded, TP 140 | +$25.60 | 10 | 0.97% |
| Front-loaded, TP 145 | +$14.27 | 11 | 1.49% |
| Front-loaded, 2-slice 50/50 (dips 40/90) | +$24.51 | 10 | 0.97% |
| Front-loaded + SMA-120 trend filter | +$12.30 | 6 | 0.97% |

Plateau check on the chosen config: TP 130–140 → +$24.51–25.60; trail
75–140 → identical; cooldown 10–20 → +$24.33–24.51; n_high 45–75 →
+$24.10–24.71; SL 120–160 → identical. TP 130 was picked over 140
because the plateau is flat there and 130 is the less greedy point.

## Final grade-local (kit, `--driver process`, Node v24.22.1)

Run twice; both runs identical.

- **Net PnL: +24.512624 USDC** (return 0.024512624; 90% interval
  24.512624 .. 24.512624)
- Trades: 10 over 1 symbol, win rate 0.800000000, max drawdown 0.009741293
- Exposure 0.383824896, Sharpe 0.052118569, **0 rejected**
- Fees: 2.034863 USDC; net PnL at 2x fees 22.469148 USDC
- Guardrails: **met** (trades ok, symbols ok, drawdown ok)
- Determinism: **L1 regrade reproduced byte for byte**; both separate runs
  gave `action_log_sha256`
  `483f216cab67f59635bb54b2c0573f4d4cbae8d2b52e57da865d1361362a3928`
- `result_sha256`
  `f60e969779cf9579d17cbe6602cb87f0ab2e13f03ca0c775bdb0ee11b8d6c6df`
  (differs from the server's by construction: local Node v24 vs server
  Node v26/grader image; the note in the grade output says this moves
  `result_sha256`, not the score)

Round trips (from the replica's trade log, matching the real grade):
+ $6.18 (bars 61→256), +$6.16 (271→316), +$6.23 (361→502),
+ $5.95 (536→896), −$0.01 (924→1287, max-hold exit at breakeven).
Only the first ladder slice ever fired on the dev window — dips never
reached 70 bps while a position was open.

## Kit check (`check --kit . --repo <workdir> --worktree`)

- **pass** competition_open, snapshot (5 files, 29,906 bytes),
  license_osi (MIT), entrypoint (main.ts, node22)
- **FAIL transcripts_present** — expected: the transcript bundle is made
  by the coordinator (`makefun bundle`), not in this build session.
- 14 skipped (all transcript-gate checks, nothing to read without a bundle)
- 5 at-submission checks (repo_public, repo_owner, repo_created_after_open,
  commit_in_repo, duplicate_snapshot) — all submission-time items for the
  coordinator; owner.json with wallet
  `82iuGUz3eESLvHY2MZP7HvmHKsZoMQE1L1wjExAhaQMX` is already in place.

## Honest fragility notes

- The +$24.51 comes from **5 round trips, 4 of them winners**; the
  strategy trades rarely (10 fills in 24 h). One lost round trip swings
  the result by ~$6.
- The dev window is two different regimes: first half +274 bps trending
  (standalone +$20.06), second half +10 bps flat/choppy (standalone
  −$1.70). The bot banks trending dips and roughly preserves capital in
  chop — but on a falling race window it would buy dips into the hard
  stop repeatedly, and the 120 bps stop is the only thing capping that.
- A trend (SMA) filter was tried and REJECTED: it killed the best early
  entries and halved the PnL.
- The ladder's slices 2–3 are untested on real fills in this window
  (never triggered); they are insurance for a deeper race-window dip,
  not proven value.
- Max drawdown 0.97% is far inside the 25% guardrail, but that is a
  property of this window's mild dips (max 131 bps from the 60-bar high),
  not of the strategy in general.
- `TOTAL_BARS = 1440` is hard-coded from the rules (both windows are
  1,440 bars); the no-entry tail depends on it.

## Files delivered

- `main.ts`, `vendor/makefun-bars.ts`, `README.md`, `LICENSE` (MIT),
  `.makefun/owner.json`, `BUILD_LOG.md` (this file).
- No GitHub repo created, no commit made, no keypair created — as tasked.
