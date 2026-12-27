// Loads the sample CSV into PostgreSQL. Safe to run many times.
// Usage: npm run import-data
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const csvPath =
  process.argv[2] ?? path.join(import.meta.dirname, '..', 'row_data', 'mini_morning_brief_sample_data.csv');

const pool = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

interface PriceRow {
  date: string;
  symbol: string;
  name: string;
  sector: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function isRealDate(text: string): boolean {
  // "2026-13-01" looks like a date but is not one, so check by converting back.
  const parsed = new Date(text);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

function toPositiveNumber(text: string, field: string): number {
  if (text === '') throw new Error(`${field} is missing`);
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${field} must be a positive number (got "${text}")`);
  return value;
}

// Turns one CSV line into a row, or throws an Error that says why the line is bad.
function parseRow(line: string): PriceRow {
  const parts = line.split(',').map((part) => part.trim());
  if (parts.length !== 9) throw new Error(`expected 9 columns, found ${parts.length}`);
  const [date, symbol, name, sector] = parts;

  if (!isRealDate(date)) throw new Error(`invalid date "${date}"`);
  if (!symbol || !name || !sector) throw new Error('symbol, name or sector is empty');

  const open = toPositiveNumber(parts[4], 'open');
  const high = toPositiveNumber(parts[5], 'high');
  const low = toPositiveNumber(parts[6], 'low');
  const close = toPositiveNumber(parts[7], 'close');
  const volume = toPositiveNumber(parts[8], 'volume');

  if (!Number.isInteger(volume)) throw new Error('volume must be a whole number');
  if (high < Math.max(open, low, close) || low > Math.min(open, high, close)) {
    throw new Error('prices are impossible (high is below another price, or low is above one)');
  }
  return { date, symbol: symbol.toUpperCase(), name, sector, open, high, low, close, volume };
}

async function saveRow(row: PriceRow): Promise<boolean> {
  await pool.query(
    'INSERT INTO instruments (symbol, name, sector) VALUES ($1, $2, $3) ON CONFLICT (symbol) DO NOTHING',
    [row.symbol, row.name, row.sector],
  );
  // ON CONFLICT DO NOTHING is what makes a second run harmless.
  const result = await pool.query(
    `INSERT INTO prices (symbol, date, open, high, low, close, volume)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (symbol, date) DO NOTHING`,
    [row.symbol, row.date, row.open, row.high, row.low, row.close, row.volume],
  );
  return result.rowCount === 1;
}

async function main(): Promise<void> {
  const lines = (await readFile(csvPath, 'utf8')).split(/\r?\n/).filter((line) => line.trim() !== '');
  const seenInFile = new Set<string>();
  let inserted = 0;
  let alreadyInDatabase = 0;
  let skipped = 0;

  // lines[0] is the header, so data starts at index 1 (= line 2 in the file).
  for (let i = 1; i < lines.length; i++) {
    try {
      const row = parseRow(lines[i]);
      const key = `${row.symbol} ${row.date}`;
      if (seenInFile.has(key)) throw new Error('duplicate of an earlier row in the file (first one kept)');
      seenInFile.add(key);

      if (await saveRow(row)) inserted++;
      else alreadyInDatabase++;
    } catch (error) {
      skipped++;
      console.log(`SKIPPED line ${i + 1}: ${(error as Error).message}  ->  ${lines[i]}`);
    }
  }

  console.log(`\nDone. inserted: ${inserted}, already in database: ${alreadyInDatabase}, skipped: ${skipped}`);
}

try {
  await main();
} catch (error) {
  console.error('Import failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
