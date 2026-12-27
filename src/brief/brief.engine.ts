// The brief engine: plain functions, no database, no Nest.
// Give it a stock's price rows and a date, and it returns the facts, flags and sentence.

export type FlagLevel = 'critical' | 'caution' | 'info';
export type BriefStatus = 'ok' | 'not_enough_history' | 'no_data';

export interface Flag {
  name: string;
  level: FlagLevel;
}

export interface StockInfo {
  symbol: string;
  name: string;
  sector: string;
}

export interface PriceRow {
  date: string; // YYYY-MM-DD
  close: number;
  volume: number;
}

export interface StockBrief extends StockInfo {
  status: BriefStatus;
  close: number | null;
  dayChangePct: number | null;
  volumeRatio: number | null;
  high20: number | null;
  low20: number | null;
  flags: Flag[];
  sentence: string;
}

const WINDOW = 20; // "previous 20 trading days"
const LEVEL_RANK: Record<FlagLevel, number> = { critical: 3, caution: 2, info: 1 };

// Rounding to 6 decimals removes floating-point noise (e.g. 4.9999999999) before comparing to 5.
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function buildStockBrief(stock: StockInfo, allRows: PriceRow[], date: string): StockBrief {
  const rows = allRows.filter((row) => row.date <= date).sort((a, b) => a.date.localeCompare(b.date));

  if (rows.length < WINDOW + 1) {
    return emptyBrief(stock, 'not_enough_history', `Not enough history for ${stock.symbol}.`);
  }
  const today = rows[rows.length - 1];
  if (today.date !== date) {
    return emptyBrief(stock, 'no_data', `${stock.symbol} has no data on this date.`);
  }

  const previous = rows.slice(-(WINDOW + 1), -1); // the 20 trading days before today
  const yesterday = previous[previous.length - 1];
  const closes = previous.map((row) => row.close);
  const averageVolume = previous.reduce((sum, row) => sum + row.volume, 0) / WINDOW;

  const dayChangePct = round(((today.close - yesterday.close) / yesterday.close) * 100);
  const volumeRatio = round(today.volume / averageVolume);
  const high20 = Math.max(...closes);
  const low20 = Math.min(...closes);

  return {
    ...stock,
    status: 'ok',
    close: today.close,
    dayChangePct,
    volumeRatio,
    high20,
    low20,
    flags: buildFlags(dayChangePct, volumeRatio, today.close, high20, low20),
    sentence: buildSentence(stock.symbol, today.close, dayChangePct, volumeRatio),
  };
}

export function buildFlags(
  dayChangePct: number,
  volumeRatio: number,
  close: number,
  high20: number,
  low20: number,
): Flag[] {
  const flags: Flag[] = [];
  const move = Math.abs(dayChangePct);

  if (move >= 5) flags.push({ name: 'Large move', level: 'critical' });
  else if (move >= 2) flags.push({ name: 'Notable move', level: 'caution' });
  if (volumeRatio >= 2) flags.push({ name: 'Volume spike', level: 'caution' });
  if (close > high20) flags.push({ name: 'New 20-day high', level: 'info' });
  if (close < low20) flags.push({ name: 'New 20-day low', level: 'info' });

  return flags;
}

export function buildSentence(symbol: string, close: number, dayChangePct: number, volumeRatio: number): string {
  const price = close.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const size = Math.abs(dayChangePct).toFixed(2);
  const direction = dayChangePct > 0 ? `up ${size}%` : dayChangePct < 0 ? `down ${size}%` : 'unchanged';
  return `${symbol} closed at ₹${price}, ${direction}, on ${volumeRatio.toFixed(1)} times its 20-day average volume.`;
}

// Highest flag level first, then biggest day change, then A-Z so the order never jumps around.
export function sortBriefs(briefs: StockBrief[]): StockBrief[] {
  return [...briefs].sort(
    (a, b) =>
      topLevelRank(b) - topLevelRank(a) ||
      Math.abs(b.dayChangePct ?? 0) - Math.abs(a.dayChangePct ?? 0) ||
      a.symbol.localeCompare(b.symbol),
  );
}

function topLevelRank(brief: StockBrief): number {
  return Math.max(0, ...brief.flags.map((flag) => LEVEL_RANK[flag.level]));
}

function emptyBrief(stock: StockInfo, status: BriefStatus, sentence: string): StockBrief {
  return {
    ...stock,
    status,
    close: null,
    dayChangePct: null,
    volumeRatio: null,
    high20: null,
    low20: null,
    flags: [],
    sentence,
  };
}
