import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/db.module.js';

@Injectable()
export class WatchlistService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findAll(userId: string) {
    const { rows } = await this.pool.query(
      `SELECT i.symbol, i.name, i.sector
       FROM watchlist w JOIN instruments i ON i.symbol = w.symbol
       WHERE w.user_id = $1 ORDER BY i.symbol`,
      [userId],
    );
    return { data: rows };
  }

  async add(userId: string, body: any) {
    const symbol = String(body?.symbol ?? '').trim().toUpperCase();
    if (!symbol) throw new BadRequestException('symbol is required');

    const found = await this.pool.query('SELECT symbol, name, sector FROM instruments WHERE symbol = $1', [symbol]);
    if (found.rowCount === 0) throw new NotFoundException(`Unknown symbol ${symbol}`);

    const result = await this.pool.query(
      'INSERT INTO watchlist (user_id, symbol) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, symbol],
    );
    if (result.rowCount === 0) throw new ConflictException(`${symbol} is already in your watchlist`);

    return { message: `${symbol} added to watchlist`, data: found.rows[0] };
  }

  async remove(userId: string, symbolParam: string) {
    const symbol = symbolParam.trim().toUpperCase();
    const result = await this.pool.query('DELETE FROM watchlist WHERE user_id = $1 AND symbol = $2', [userId, symbol]);
    if (result.rowCount === 0) throw new NotFoundException(`${symbol} is not in your watchlist`);

    return { message: `${symbol} removed from watchlist`, data: { symbol } };
  }
}
