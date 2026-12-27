import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/db.module.js';

@Injectable()
export class InstrumentsService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findAll() {
    const { rows } = await this.pool.query('SELECT symbol, name, sector FROM instruments ORDER BY symbol');
    return { data: rows };
  }
}
