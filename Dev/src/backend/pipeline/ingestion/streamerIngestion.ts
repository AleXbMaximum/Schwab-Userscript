import type {
  HoldingsRow,
  QuoteItem,
} from "../../../shared/types/holdings";
import type { StreamerUpdate } from "backend/core/network/types";
import { getHoldingsKey } from "../../../shared/utils/domain/holdingsKeys";
import type { SymbolMap } from "./HoldingsIndexBuilder";
import { toFiniteNumberOrNullNoSentinel } from "backend/core/network/schwab/parsing/numberParsers";
import { logService } from "../../../shared/log/core/LogService";
import { INDEX_SYMBOLS_SET as INDEX_SYMBOLS } from "../indexSymbols";
import type {
  RawDataState,
  StreamerIngestionMode,
  StreamerIngestionResult,
} from "./DataIngestion";

const streamerFlow = logService.namespace("flow:strm");

// Streamer writes only STREAMER_OWNED fields (see FieldMergePolicy.ts).
// Display fields (price, marketValue, dayChange, dayChngPerc, gainLoss,
// priceChng, priceChngPrc) are NEVER written here — they are derived at
// read time by `shared/utils/domain/priceDerivation`. That avoids the
// write conflict where streamer's stale lastPrice would overwrite the
// REST snapshot's mark price (the original options flicker bug).
const STREAMER_ROW_FIELDS = [
  "lastPrice",
  "bid",
  "ask",
  "bidSize",
  "askSize",
  "lastSize",
  "openPrice",
  "dayHigh",
  "dayLow",
  "closePrice",
  "volume",
  "openInterest",
  "impliedVolatility",
  "delta",
  "gamma",
  "theta",
  "vega",
  "rho",
  "dividendYield",
] as const;

const ROW_FIELDS_INIT = Symbol("fieldsInit");

function ensureRowFieldObjects(row: HoldingsRow): void {
  if ((row as any)[ROW_FIELDS_INIT]) return;
  for (const f of STREAMER_ROW_FIELDS) {
    if (!(row as any)[f] || typeof (row as any)[f] !== "object") {
      (row as any)[f] = {};
    }
  }
  (row as any)[ROW_FIELDS_INIT] = true;
}

// Streamer update key → row cell name. Writes go to `row.<cell>.val`.
// Each entry is owned by the streamer per FieldMergePolicy.STREAMER_OWNED_FIELDS.
const FIELD_WRITE_MAP: ReadonlyArray<[keyof StreamerUpdate, string]> = [
  ["lastPrice", "lastPrice"],
  ["bidPrice", "bid"],
  ["askPrice", "ask"],
  ["bidSize", "bidSize"],
  ["askSize", "askSize"],
  ["lastSize", "lastSize"],
  ["openPrice", "openPrice"],
  ["highPrice", "dayHigh"],
  ["lowPrice", "dayLow"],
  ["closePrice", "closePrice"],
  ["totalVolume", "volume"],
  ["openInterest", "openInterest"],
  ["volatility", "impliedVolatility"],
  ["delta", "delta"],
  ["gamma", "gamma"],
  ["theta", "theta"],
  ["vega", "vega"],
  ["rho", "rho"],
  ["dividendYield", "dividendYield"],
];

function applyUpdateToRow(
  row: HoldingsRow,
  update: StreamerUpdate,
  mode: StreamerIngestionMode,
): void {
  ensureRowFieldObjects(row);

  if (mode === "day_change_only") {
    // Minimal-CPU path used during high-rate ticks: propagate only lastPrice
    // so the day-change derivation re-evaluates against the new price.
    const lastPrice = toFiniteNumberOrNullNoSentinel(update.lastPrice);
    if (lastPrice !== null) (row as any).lastPrice.val = lastPrice;
    return;
  }

  for (const [updateKey, rowField] of FIELD_WRITE_MAP) {
    const value = toFiniteNumberOrNullNoSentinel(update[updateKey]);
    if (value !== null) (row as any)[rowField].val = value;
  }
}

function applyUpdateToIndex(
  quoteItem: QuoteItem,
  update: StreamerUpdate,
  mode: StreamerIngestionMode,
): void {
  const quote = quoteItem.quote;

  if (mode !== "day_change_only") {
    const lastPrice = toFiniteNumberOrNullNoSentinel(update.lastPrice);
    if (lastPrice !== null) {
      quote.lastPrice = lastPrice;
    }
  }

  const netChange = toFiniteNumberOrNullNoSentinel(update.netChange);
  if (netChange !== null) {
    quote.netChange = netChange;
  }

  const percentChange = toFiniteNumberOrNullNoSentinel(update.netPercentChange);
  if (percentChange !== null) {
    quote.netChangePercent = percentChange;
  }
}

function createEmptyQuoteItem(symbol: string): QuoteItem {
  return {
    reference: { symbol },
    quote: { lastPrice: 0, netChange: 0, netChangePercent: 0 },
  } as QuoteItem;
}

export function applyStreamerUpdates(
  currentState: RawDataState,
  updates: StreamerUpdate[],
  symbolMap: SymbolMap,
  mode: StreamerIngestionMode = "full",
): StreamerIngestionResult {
  if (mode === "disabled") {
    streamerFlow.debug("blocked", { mode, updateCount: updates.length });
    return {
      newState: currentState,
      touchedHoldingsKeys: new Set(),
      touchedSymbols: new Set(),
    };
  }

  const touchedHoldingsKeys = new Set<string>();
  const touchedSymbols = new Set<string>();
  let hasChanges = false;
  let holdingsMatched = 0;
  let holdingsUnmatched = 0;
  let indexMatched = 0;

  for (const update of updates) {
    const symbol = update.symbol;
    touchedSymbols.add(symbol);

    const row = symbolMap.get(symbol);
    if (row) {
      const pk = getHoldingsKey(row);
      if (pk) {
        applyUpdateToRow(row, update, mode);

        touchedHoldingsKeys.add(pk);
        hasChanges = true;
        holdingsMatched++;
      }
    } else if (!INDEX_SYMBOLS.has(symbol)) {
      holdingsUnmatched++;
    }

    if (INDEX_SYMBOLS.has(symbol)) {
      if (!currentState.quotesBySymbol[symbol]) {
        currentState.quotesBySymbol[symbol] = createEmptyQuoteItem(symbol);
      }
      applyUpdateToIndex(currentState.quotesBySymbol[symbol], update, mode);
      hasChanges = true;
      indexMatched++;
    }
  }

  streamerFlow.debug("applied", () => {
    const sampleRows: Record<string, unknown>[] = [];
    let i = 0;
    for (const update of updates) {
      if (i >= 3) break;
      const row = symbolMap.get(update.symbol);
      if (row) {
        sampleRows.push({
          sym: update.symbol,
          lastPrice: (row as any).lastPrice?.val,
          bid: (row as any).bid?.val,
          ask: (row as any).ask?.val,
        });
        i++;
      }
    }
    return {
      mode,
      updateCount: updates.length,
      holdingsMatched,
      holdingsUnmatched,
      indexMatched,
      touchedKeys: touchedHoldingsKeys.size,
      hasChanges,
      sampleRows,
    };
  });

  if (hasChanges) {
    currentState.lastUpdated = Date.now();
  }

  return {
    newState: currentState,
    touchedHoldingsKeys,
    touchedSymbols,
  };
}
