// ── Holdings-row field ownership ────────────────────────────────────────────
// Single source of truth for "who is allowed to write to each row field".
//
// The ingestion pipeline has three writers:
//   1. REST holdings snapshot (`applyHoldings` in DataIngestion.ts) —
//      replaces the row wholesale on each refresh (every ~10s).
//   2. REST quotes (`mergeQuoteIntoRow` in DataIngestion.ts) — equity-only
//      conditional fill of bid/ask/lastPrice/sizes.
//   3. Streamer (`applyUpdateToRow` in streamerIngestion.ts) — applies the
//      WebSocket deltas in-place on every tick.
//
// Field categories:
//   - REST_SNAPSHOT_OWNED: only REST holdings writes these. Streamer must not
//     touch them, otherwise stale streamer values clobber the broker's
//     authoritative snapshot (this was the option-price flicker bug).
//   - STREAMER_OWNED: streamer writes these in real time. REST holdings does
//     not necessarily return them on refresh, so SentinelNormalizer carries
//     forward the previous streamer values when the new snapshot is missing
//     the field (the "overlay preservation" mechanism).
//   - DERIVED: computed at read time by `shared/utils/domain/priceDerivation`.
//     No ingestion writer should set these on the row. The REST snapshot may
//     still seed them on first load; readers treat seeded values as fallback
//     only.
//
// Display values (PRICE, MKT VAL, DAY CHNG, GAIN/LOSS, etc.) are computed
// from raw inputs via priceDerivation — never read directly off the row's
// derived fields.

// Fields written exclusively by REST holdings snapshot.
// Streamer's `applyUpdateToRow` must NOT write to these.
export const REST_SNAPSHOT_OWNED_FIELDS = [
  "price", // -> HoldingsRow.price.price (Schwab mark/indicative; stable for options)
  "costBasis", // -> HoldingsRow.costBasis (never changes intraday)
  "qty", // -> HoldingsRow.qty (changes only on a trade fill)
] as const;

// Fields written by the streamer (and seeded by REST holdings on initial
// load). The REST snapshot does not always re-emit these on refresh, so
// SentinelNormalizer carries forward the prior values when the new snapshot
// row is missing them.
export const STREAMER_OWNED_FIELDS = [
  "lastPrice", // -> HoldingsRow.lastPrice.val (last trade)
  "bid", // -> HoldingsRow.bid.val
  "ask", // -> HoldingsRow.ask.val
  "bidSize", // -> HoldingsRow.bidSize.val
  "askSize", // -> HoldingsRow.askSize.val
  "lastSize", // -> HoldingsRow.lastSize.val
  "openPrice", // -> HoldingsRow.openPrice.val (today's open)
  "dayHigh", // -> HoldingsRow.dayHigh.val
  "dayLow", // -> HoldingsRow.dayLow.val
  "closePrice", // -> HoldingsRow.closePrice.val (prior close)
  "volume", // -> HoldingsRow.volume.val
  "openInterest", // -> HoldingsRow.openInterest.val
  "impliedVolatility", // -> HoldingsRow.impliedVolatility.val
  "dividendYield", // -> HoldingsRow.dividendYield.val
  "delta", // -> HoldingsRow.delta.val (option Greek)
  "gamma", // -> HoldingsRow.gamma.val
  "theta", // -> HoldingsRow.theta.val
  "vega", // -> HoldingsRow.vega.val
  "rho", // -> HoldingsRow.rho.val
] as const;

// Display values computed from raw inputs by priceDerivation. No ingestion
// writer should write to these on the row. Listed here to document intent
// and serve as a reference for code reviewers.
export const DERIVED_DISPLAY_FIELDS = [
  "marketValue", // computed from displayPrice × qty × multiplier
  "dayChange", // computed from (displayPrice − closePrice) × qty × multiplier
  "dayChngPerc",
  "gainLoss", // computed from marketValue − costBasis
  "priceChng", // computed from displayPrice − closePrice
  "priceChngPrc",
] as const;

// Convenience union used by SentinelNormalizer to decide which fields are
// eligible for carry-forward when REST snapshot row is missing a value.
// REST-owned fields are always re-emitted by REST so don't need carry-forward;
// derived fields are not written to the row at all.
export const MARKET_DATA_FIELDS: readonly string[] = [...STREAMER_OWNED_FIELDS];
