// ── Holdings-row value extraction (legacy facade) ───────────────────────────
// Thin compatibility layer over the canonical price/value derivation in
// `shared/utils/domain/priceDerivation`. All real logic lives there — these
// wrappers exist only so existing call sites (PortfolioAggregator,
// UnderlyingAggregator, hierarchyRowBuilders, …) can keep importing the
// historical names without duplicating computation.

import {
  getDisplayPrice,
  getDayChangeDol,
  getGainLossDol,
  getMarketValueDol,
} from "../../../../shared/utils/domain/priceDerivation";

export const extractPrice = getDisplayPrice;
export const extractMarketValue = getMarketValueDol;
export const extractDayChange = getDayChangeDol;
export const extractGainLoss = getGainLossDol;

/** Cost basis is REST-snapshot-owned; read directly. */
export function extractCostBasis(row: any): number | null {
  const cb = row?.costBasis;
  if (!cb) return null;
  const val = cb.cstBasis ?? cb.val;
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

/** Quantity is REST-snapshot-owned; read directly. */
export function extractQty(row: any): number | null {
  const qty = row?.qty?.qty ?? row?.qty?.val;
  return typeof qty === "number" ? qty : null;
}
