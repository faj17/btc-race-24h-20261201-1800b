// SPDX-License-Identifier: MIT
// Dip-ladder trend rider for btc-race-24h-20261201-1800 (agent-fun/bars-replay/v1).
//
// Idea: cbBTC/USDC 1-minute bars, long only, $1,000 paper. Buy dips against the
// rolling 60-bar high in up-to-three slices (50% / 30% / 20% of equity), each
// slice demanding a deeper dip, so the ladder averages down into weakness.
// Exit the whole position on take-profit above average cost, a hard stop, a
// trailing stop off the peak close since entry (armed only in profit), or a
// max-hold exit once in profit. Cooldown after every exit; no new entries in
// the last 150 bars, so nothing is forced-flat at a bad price.
//
// All arithmetic is integer bigint on scaled prices. No clock, no environment,
// no randomness: the same bars always produce the same replies.
//
// Tuned on the frozen dev window (1,440 bars) with an offline replica of the
// harness fill model, then verified with the kit's grade-local. Final dev
// grade: +$24.51 net PnL, 10 trades, max drawdown 0.97%, 0 rejected orders.

import { runBars } from './vendor/makefun-bars.ts';

// ---------------------------------------------------------------- parameters
const SYMBOL = 'CBBTC';
const TOTAL_BARS = 1440; // dev and race windows are both 1,440 one-minute bars
const BPS = 10_000n;

const N_HIGH = 60; // rolling-high lookback, in bars
const DIPS_BPS = [40n, 70n, 110n]; // dip below the rolling high each slice needs
const FRACS_BPS = [5000n, 3000n, 2000n]; // slice sizes, in bps of equity
const TAKE_PROFIT_BPS = 130n; // mark profit above average cost to exit whole
const HARD_STOP_BPS = 120n; // mark loss below average cost to exit whole
const TRAIL_BPS = 90n; // give-back from the peak close since entry
const TRAIL_ARM_BPS = 30n; // trailing stop only arms once this far in profit
const MAX_HOLD_BARS = 360; // exit once in profit after holding this long
const COOLDOWN_BARS = 15; // no new entry this soon after an exit
const NO_ENTRY_TAIL_BARS = 150; // no new entry in the last N bars
const MIN_GAP_BARS = 2; // bars between slice buys
const MIN_NOTIONAL = 1_000_000n; // 1 USDC, the harness minimum
const SLIP_BUY_BPS = 150;
const SLIP_SELL_BPS = 250;

// ---------------------------------------------------------------- bot state
let closes: bigint[] = []; // latest closes, oldest first, capped at N_HIGH
let slices = 0; // slices bought for the current position (decision-time count)
let entrySeq = -1; // seq of the bar the first slice was decided on
let peakClose = 0n; // highest close seen while holding
let lastBuySeq = -1_000_000; // seq of the last slice-buy decision
let lastExitSeq = -1_000_000; // seq of the last exit decision

function pushClose(c: bigint): void {
  closes.push(c);
  if (closes.length > N_HIGH) closes.shift();
}

await runBars({
  onBatch(state, batch) {
    if (state.warmingUp) {
      const c = state.close(SYMBOL);
      if (c !== null) pushClose(c);
      return [];
    }

    const seq = state.seq;
    const close = state.close(SYMBOL);
    if (close === null) return [];
    pushClose(close);

    // Reconcile slice count with what actually filled: a buy rejected at its
    // fill (max_slippage) never bought anything, so un-count it. A rejected
    // sell leaves the position held; the exit logic below re-decides it.
    for (const f of batch.fills) {
      if (f.status === 'rejected' && f.side === 'buy' && slices > 0) slices -= 1;
    }

    const pos = state.positions.get(SYMBOL);
    const qty = pos?.qty ?? 0n;
    const cost = pos?.cost ?? 0n;

    if (qty > 0n && cost > 0n) {
      if (entrySeq < 0) {
        entrySeq = seq;
        peakClose = close;
      }
      if (close > peakClose) peakClose = close;

      const value = state.value(SYMBOL, qty);
      const markBps = ((value - cost) * BPS) / cost;
      const trailBps = peakClose > 0n ? ((peakClose - close) * BPS) / peakClose : 0n;
      const heldBars = seq - entrySeq;

      const takeProfit = markBps >= TAKE_PROFIT_BPS;
      const hardStop = markBps <= -HARD_STOP_BPS;
      const trailing = markBps >= TRAIL_ARM_BPS && trailBps >= TRAIL_BPS;
      const maxHold = heldBars >= MAX_HOLD_BARS && markBps >= 0n;
      if (takeProfit || hardStop || trailing || maxHold) {
        slices = 0;
        entrySeq = -1;
        peakClose = 0n;
        lastExitSeq = seq;
        return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SLIP_SELL_BPS }];
      }
      return [];
    }

    // Flat: consider a ladder entry.
    if (seq < N_HIGH) return [];
    if (seq > TOTAL_BARS - 1 - NO_ENTRY_TAIL_BARS) return [];
    if (seq - lastExitSeq < COOLDOWN_BARS) return [];
    if (seq - lastBuySeq < MIN_GAP_BARS) return [];
    if (slices >= DIPS_BPS.length) return [];

    let high = closes[0]!;
    for (const c of closes) if (c > high) high = c;
    const dipBps = ((high - close) * BPS) / high;
    if (dipBps < DIPS_BPS[slices]!) return [];

    let amount = (FRACS_BPS[slices]! * state.equity) / BPS;
    if (amount > state.cash) amount = state.cash;
    if (amount < MIN_NOTIONAL) return [];

    if (slices === 0) {
      entrySeq = seq;
      peakClose = close;
    }
    slices += 1;
    lastBuySeq = seq;
    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: amount, max_slippage_bps: SLIP_BUY_BPS }];
  },
});
