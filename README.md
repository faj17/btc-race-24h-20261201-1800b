[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/faj17/btc-race-24h-20261201-1800b/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/faj17/btc-race-24h-20261201-1800b/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

# btc-race-24h-20261201-1800b — Dip-Ladder Trend Rider

A trading bot for the make.fun competition **"Race a BTC trading bot live for
24 hours"** (`btc-race-24h-20261201-1800`, $100 prize). It trades cbBTC/USDC
on 1-minute bars under the `agent-fun/bars-replay/v1` protocol, long only,
starting from $1,000 paper.

## Strategy

Buy dips against the rolling 60-bar high, in up to three slices that average
down into weakness; exit the whole position when the trade has paid.

- **Entries (ladder).** When flat, if the latest close sits at least 40 bps
  below the highest close of the last 60 bars, buy a first slice of 50% of
  equity. A second slice (30%) needs a 70 bps dip, a third (20%) a 110 bps
  dip, each at least 2 bars after the previous slice. The deeper slices exist
  for deeper sell-offs; on the dev window only the first slice ever fired.
- **Exits (whole position).** Take-profit at +130 bps of mark profit above
  average cost (fees included in cost). Hard stop at −120 bps. Trailing stop:
  once +30 bps in profit, exit if the close gives back 90 bps from the peak
  close since entry. Max-hold exit after 360 bars, only once in profit.
- **Discipline.** 15-bar cooldown after any exit. No new entries in the last
  150 bars, so the bot never buys right before the end-of-window flatten.
  Orders fill at the next bar's open; max slippage 150 bps on buys, 250 bps
  on sells (1-minute moves are ~±25 bps at p99, so fills are effectively
  never rejected for slippage).

All arithmetic is integer `bigint` on scaled prices. No clock, no environment,
no randomness — the bot is a pure function of the bars, so two runs produce
byte-identical action logs.

## Dev-window result (frozen 1,440 bars, kit `grade-local`)

| Metric | Value |
| --- | --- |
| Net PnL | **+24.512624 USDC** (+2.45%) |
| Trades | 10 (5 round trips, 4 winners) |
| Max drawdown | 0.009741293 (0.97%, guardrail 25%) |
| Fees paid | 2.034863 USDC |
| Net PnL at 2x fees | 22.469148 USDC |
| Rejected orders | 0 |
| Guardrails | met |
| Determinism | L1 regrade reproduced byte for byte; two separate `grade-local` runs gave the same `action_log_sha256` |

The five round trips: +$6.18, +$6.16, +$6.23, +$5.95, −$0.01 (the last
exited on max-hold at breakeven). The dev window rose +286 bps overall with
a strong first half (+274 bps) and a flat second half (+10 bps); the bot
banked the trending half and roughly preserved capital in the flat half
(−$1.70 on the second half run standalone).

## Files

- `main.ts` — the bot (Node, erasable TypeScript).
- `vendor/makefun-bars.ts` — the kit's SDK shim, copied byte-identical.
- `README.md`, `LICENSE` (MIT), `BUILD_LOG.md` — this file, the licence,
  and the build log.
- `.makefun/owner.json` — the entrant wallet.

## Run the local grade

From the kit directory:

```sh
node cli/makefun.mjs grade-local --kit . --bot <this repo> --driver process
node cli/makefun.mjs check --kit . --repo <this repo>
```
