// ── Price & display-value derivation ────────────────────────────────────────
// Canonical, asset-type-aware computation of the values shown in the holdings
// table and aggregated into portfolio rollups.
//
// Why this module exists:
//   - Raw row state is written by multiple sources (REST holdings snapshot,
//     REST quotes, streamer deltas, overnight feed). Each source has different
//     freshness and accuracy characteristics for different asset types.
//   - Display values (price, market value, day change, gain/loss) should be
//     computed *here* from raw inputs — never written to the row by writers.
//     That keeps the row layer source-of-truth-per-field and prevents the
//     write-conflict flicker that was the original motivation for this module.
//
// Source ownership the rest of the codebase enforces:
//   - REST snapshot owns: `price.price`, `closePrice`, `costBasis`, `qty`
//   - Streamer overlay owns: `lastPrice`, `bid`, `ask`, sizes, Greeks, `mark`,
//     `volume`, `openInterest`, `impliedVolatility`, intraday OHLC
//   - Display fields (`marketValue`, `dayChange`, `dayChngPerc`, `gainLoss*`,
//     `priceChng`, `priceChngPrc`) are derived here and not written by any
//     ingestion writer. The snapshot may still seed them on initial load;
//     callers should treat the seeded values as fallback only.

import type { HoldingsRow } from "../../types/holdings";
import { isFiniteNumber } from "../math/guards";
import { DEFAULT_OPTION_MULTIPLIER, isOption } from "./holdingsKeys";

function firstFinite(...candidates: Array<unknown>): number | null {
  for (const c of candidates) {
    if (isFiniteNumber(c)) return c;
  }
  return null;
}

function getQty(row: HoldingsRow): number | null {
  const q = (row as any)?.qty;
  return firstFinite(q?.qty, q?.val, q?.qtyBeforeSplt);
}

function getClose(row: HoldingsRow): number | null {
  return firstFinite((row as any)?.closePrice?.val);
}

function getCostBasis(row: HoldingsRow): number | null {
  const cb = (row as any)?.costBasis;
  return firstFinite(cb?.cstBasis, cb?.val);
}

function getMultiplier(row: HoldingsRow): number {
  return isOption(row) ? DEFAULT_OPTION_MULTIPLIER : 1;
}

/**
 * Asset-type aware display price.
 *
 * For STOCKS, streamer's lastPrice is real-time and matches the broker's
 * snapshot at refresh moments, so it takes priority. The REST snapshot
 * (`price.price`) is the 10s-stale fallback used before the first streamer
 * tick arrives.
 *
 * For OPTIONS, the REST snapshot's `price.price` is Schwab's mark/indicative
 * price. For illiquid contracts that field is far more current than the
 * streamer's lastPrice (which is the last actual trade, possibly hours old).
 * So the snapshot takes priority and lastPrice is the fallback.
 */
export function getDisplayPrice(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const lastPrice = firstFinite((row as any).lastPrice?.val);
  const snapshotPrice = firstFinite((row as any).price?.price);
  const snapshotVal = firstFinite((row as any).price?.val);
  if (isOption(row)) {
    return snapshotPrice ?? lastPrice ?? snapshotVal;
  }
  return lastPrice ?? snapshotPrice ?? snapshotVal;
}

/**
 * Market value in dollars: displayPrice × qty × multiplier.
 * Falls back to the REST snapshot's pre-computed value only when the inputs
 * needed for derivation are missing (e.g. before the first refresh).
 */
export function getMarketValueDol(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const price = getDisplayPrice(row);
  const qty = getQty(row);
  if (price != null && qty != null) {
    return price * qty * getMultiplier(row);
  }
  return firstFinite((row as any).marketValue?.val);
}

/** Price change since prior close, in dollars per share/contract. */
export function getPriceChngDol(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const price = getDisplayPrice(row);
  const close = getClose(row);
  if (price != null && close != null) {
    return price - close;
  }
  return firstFinite((row as any).priceChng?.val);
}

/** Price change since prior close, as a ratio of close. */
export function getPriceChngPct(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const change = getPriceChngDol(row);
  const close = getClose(row);
  if (change != null && close != null && close !== 0) {
    return change / close;
  }
  return firstFinite((row as any).priceChngPrc?.val);
}

/** Day change in dollars on the position. */
export function getDayChangeDol(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const change = getPriceChngDol(row);
  const qty = getQty(row);
  if (change != null && qty != null) {
    return change * qty * getMultiplier(row);
  }
  return firstFinite((row as any).dayChange?.val);
}

/** Day change as a ratio of start-of-day market value (sign-corrected). */
export function getDayChangePct(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const dayChange = getDayChangeDol(row);
  const close = getClose(row);
  const qty = getQty(row);
  if (dayChange != null && close != null && qty != null) {
    const startOfDayMV = close * qty * getMultiplier(row);
    if (startOfDayMV !== 0) return dayChange / Math.abs(startOfDayMV);
  }
  return firstFinite((row as any).dayChngPerc?.val);
}

/** Gain/loss in dollars: marketValue − costBasis. */
export function getGainLossDol(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const mv = getMarketValueDol(row);
  const cb = getCostBasis(row);
  if (mv != null && cb != null) {
    return mv - cb;
  }
  const gl = (row as any).gainLoss;
  return firstFinite(gl?.gainLossDlr, gl?.val);
}

/** Gain/loss as a ratio of cost basis (sign-corrected). */
export function getGainLossPct(
  row: HoldingsRow | null | undefined,
): number | null {
  if (!row) return null;
  const gl = getGainLossDol(row);
  const cb = getCostBasis(row);
  if (gl != null && cb != null && cb !== 0) {
    return gl / Math.abs(cb);
  }
  return firstFinite((row as any).gainLoss?.gainLossPct);
}
