import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/db.module.js';
import { buildStockBrief, sortBriefs, type PriceRow, type StockInfo } from './brief.engine.js';

@Injectable()
export class BriefService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async getBrief(userId: string, dateParam?: string) {
    const date = dateParam ?? (await this.latestDate());
    if (dateParam && !isRealDate(dateParam)) {
      throw new BadRequestException('date must be a real date in YYYY-MM-DD format');
    }
    if (!(await this.hasData(date))) throw new NotFoundException(`No market data for ${date}`);

    const stocks = await this.watchlistStocks(userId);
    const rows = await this.priceRows(stocks.map((s) => s.symbol), date);

    const briefs = stocks.map((stock) => buildStockBrief(stock, rows[stock.symbol] ?? [], date));
    return { data: { date, briefs: sortBriefs(briefs) } };
  }

  private async latestDate(): Promise<string> {
    const { rows } = await this.pool.query("SELECT to_char(MAX(date), 'YYYY-MM-DD') AS date FROM prices");
    if (!rows[0].date) throw new NotFoundException('No price data has been imported yet');
    return rows[0].date;
  }

  private async hasData(date: string): Promise<boolean> {
    if (!isRealDate(date)) return false;
    const { rowCount } = await this.pool.query('SELECT 1 FROM prices WHERE date = $1 LIMIT 1', [date]);
    return rowCount === 1;
  }

  private async watchlistStocks(userId: string): Promise<StockInfo[]> {
    const { rows } = await this.pool.query(
      `SELECT i.symbol, i.name, i.sector
       FROM watchlist w JOIN instruments i ON i.symbol = w.symbol
       WHERE w.user_id = $1`,
      [userId],
    );
    return rows;
  }

  // Returns each stock's rows up to the date, grouped by symbol.
  // ::float8 turns NUMERIC/BIGINT (which pg sends as text) into real numbers.
  private async priceRows(symbols: string[], date: string): Promise<Record<string, PriceRow[]>> {
    const { rows } = await this.pool.query(
      `SELECT symbol, to_char(date, 'YYYY-MM-DD') AS date, close::float8 AS close, volume::float8 AS volume
       FROM prices WHERE symbol = ANY($1) AND date <= $2 ORDER BY date`,
      [symbols, date],
    );
    const bySymbol: Record<string, PriceRow[]> = {};
    for (const { symbol, ...row } of rows) (bySymbol[symbol] ??= []).push(row);
    return bySymbol;
  }
}

function isRealDate(text: string): boolean {
  const parsed = new Date(text);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}
