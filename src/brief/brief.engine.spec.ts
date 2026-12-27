import { buildSentence, buildStockBrief, sortBriefs, type PriceRow, type StockBrief } from './brief.engine.js';

const stock = { symbol: 'TEST', name: 'Test Ltd', sector: 'Testing' };

function dateOf(index: number): string {
  return new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10);
}

// 21 days of flat data (close 100, volume 1000) where we can change the last day.
function makeRows(today: Partial<PriceRow> = {}, count = 21): PriceRow[] {
  const rows = Array.from({ length: count }, (_, i) => ({ date: dateOf(i), close: 100, volume: 1000 }));
  rows[count - 1] = { ...rows[count - 1], ...today };
  return rows;
}

const lastDate = dateOf(20);
const briefFor = (today: Partial<PriceRow>) => buildStockBrief(stock, makeRows(today), lastDate);
const flagNames = (brief: StockBrief) => brief.flags.map((flag) => flag.name);

describe('calculations', () => {
  it('calculates close, day change, volume ratio and 20-day high/low', () => {
    const rows = makeRows({ close: 103.2, volume: 2600 });
    rows[0].close = 90; // lowest in the window
    rows[5].close = 110; // highest in the window
    rows[19].close = 100; // previous trading day

    const brief = buildStockBrief(stock, rows, lastDate);

    expect(brief.status).toBe('ok');
    expect(brief.close).toBe(103.2);
    expect(brief.dayChangePct).toBe(3.2); // (103.2 - 100) / 100 * 100
    expect(brief.volumeRatio).toBe(2.6); // 2600 / 1000
    expect(brief.high20).toBe(110);
    expect(brief.low20).toBe(90);
  });

  it('does not count the brief date in the 20-day window', () => {
    const brief = briefFor({ close: 500 });
    expect(brief.high20).toBe(100);
  });

  it('ignores rows after the brief date', () => {
    const rows = [...makeRows(), { date: dateOf(21), close: 999, volume: 999 }];
    expect(buildStockBrief(stock, rows, lastDate).close).toBe(100);
  });

  it('uses the previous trading day for the day change, not the 20-day average', () => {
    const rows = makeRows({ close: 110 });
    rows[19].close = 80; // yesterday
    expect(buildStockBrief(stock, rows, lastDate).dayChangePct).toBe(37.5); // (110 - 80) / 80 * 100
  });
});

describe('flag rules', () => {
  it('Large move (critical) at 5% or more, up or down', () => {
    expect(flagNames(briefFor({ close: 105 }))).toContain('Large move');
    expect(flagNames(briefFor({ close: 95 }))).toContain('Large move');
    expect(briefFor({ close: 105 }).flags[0].level).toBe('critical');
  });

  it('Notable move (caution) from 2% up to but not including 5%', () => {
    expect(flagNames(briefFor({ close: 102 }))).toEqual(['Notable move', 'New 20-day high']);
    expect(flagNames(briefFor({ close: 98 }))).toEqual(['Notable move', 'New 20-day low']);
    expect(flagNames(briefFor({ close: 104.99 }))).toContain('Notable move');
    expect(flagNames(briefFor({ close: 104.99 }))).not.toContain('Large move');
  });

  it('no move flag below 2%', () => {
    const names = flagNames(briefFor({ close: 101.99 }));
    expect(names).not.toContain('Notable move');
    expect(names).not.toContain('Large move');
  });

  it('Volume spike (caution) at ratio 2.0 or more', () => {
    expect(flagNames(briefFor({ volume: 2000 }))).toEqual(['Volume spike']);
    expect(flagNames(briefFor({ volume: 1999 }))).toEqual([]);
    expect(briefFor({ volume: 2000 }).flags[0].level).toBe('caution');
  });

  it('New 20-day high (info) only when close is above the high', () => {
    expect(flagNames(briefFor({ close: 101 }))).toContain('New 20-day high');
    expect(flagNames(briefFor({ close: 100 }))).toEqual([]); // equal is not "above"
  });

  it('New 20-day low (info) only when close is below the low', () => {
    expect(flagNames(briefFor({ close: 99 }))).toContain('New 20-day low');
    expect(flagNames(briefFor({ close: 100 }))).toEqual([]);
  });

  it('a stock can have several flags', () => {
    expect(flagNames(briefFor({ close: 106, volume: 3000 }))).toEqual([
      'Large move',
      'Volume spike',
      'New 20-day high',
    ]);
  });
});

describe('not enough history', () => {
  it('needs 21 trading days: 20 rows is not enough', () => {
    const brief = buildStockBrief(stock, makeRows({}, 20), dateOf(19));
    expect(brief.status).toBe('not_enough_history');
    expect(brief.flags).toEqual([]);
    expect(brief.close).toBeNull();
    expect(brief.sentence).toContain('Not enough history');
  });

  it('21 rows is enough', () => {
    expect(buildStockBrief(stock, makeRows({}, 21), dateOf(20)).status).toBe('ok');
  });

  it('only counts rows up to the brief date', () => {
    expect(buildStockBrief(stock, makeRows({}, 25), dateOf(15)).status).toBe('not_enough_history');
  });
});

describe('no data on the brief date', () => {
  it('reports no_data when the stock did not trade that day', () => {
    const brief = buildStockBrief(stock, makeRows({}, 25), dateOf(40));
    expect(brief.status).toBe('no_data');
    expect(brief.flags).toEqual([]);
  });
});

describe('sentence', () => {
  it('is built from the facts', () => {
    expect(buildSentence('ALPHAENG', 1412.71, 3.2, 2.6)).toBe(
      'ALPHAENG closed at ₹1,412.71, up 3.20%, on 2.6 times its 20-day average volume.',
    );
  });

  it('says down for a fall and unchanged for zero', () => {
    expect(buildSentence('X', 100, -1.5, 1)).toContain('down 1.50%');
    expect(buildSentence('X', 100, 0, 1)).toContain('unchanged');
  });
});

describe('ordering', () => {
  const brief = (symbol: string, change: number | null, flags: StockBrief['flags']): StockBrief => ({
    ...stock,
    symbol,
    status: 'ok',
    close: 100,
    dayChangePct: change,
    volumeRatio: 1,
    high20: 100,
    low20: 100,
    flags,
    sentence: '',
  });
  const critical = { name: 'Large move', level: 'critical' as const };
  const caution = { name: 'Notable move', level: 'caution' as const };
  const info = { name: 'New 20-day high', level: 'info' as const };

  it('sorts by highest flag level: critical, caution, info, none', () => {
    const sorted = sortBriefs([
      brief('NONE', 0.5, []),
      brief('INFO', 0.5, [info]),
      brief('CAUTION', 0.5, [caution]),
      brief('CRITICAL', 0.5, [critical]),
    ]);
    expect(sorted.map((b) => b.symbol)).toEqual(['CRITICAL', 'CAUTION', 'INFO', 'NONE']);
  });

  it('uses the highest level when a stock has several flags', () => {
    const sorted = sortBriefs([brief('A', 9, [info]), brief('B', 1, [info, critical])]);
    expect(sorted[0].symbol).toBe('B');
  });

  it('within the same level, the larger day change (up or down) comes first', () => {
    const sorted = sortBriefs([brief('SMALL', 2.1, [caution]), brief('BIG', -4.5, [caution]), brief('MID', 3, [caution])]);
    expect(sorted.map((b) => b.symbol)).toEqual(['BIG', 'MID', 'SMALL']);
  });

  it('does not change the original array', () => {
    const list = [brief('B', 1, []), brief('A', 1, [])];
    sortBriefs(list);
    expect(list[0].symbol).toBe('B');
  });
});
