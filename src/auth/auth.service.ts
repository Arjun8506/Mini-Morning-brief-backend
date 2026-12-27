import { BadRequestException, ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/db.module.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UNIQUE_VIOLATION = '23505';

@Injectable()
export class AuthService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async signup(body: any) {
    const name = String(body?.name ?? '').trim();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');

    if (!name) throw new BadRequestException('Name is required');
    if (!EMAIL_PATTERN.test(email)) throw new BadRequestException('A valid email is required');
    if (password.length < 8) throw new BadRequestException('Password must be at least 8 characters');

    const hash = await bcrypt.hash(password, 10);
    try {
      const { rows } = await this.pool.query(
        'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email',
        [name, email, hash],
      );
      return { message: 'Account created', data: this.withToken(rows[0]) };
    } catch (error: any) {
      if (error.code === UNIQUE_VIOLATION) throw new ConflictException('Email is already registered');
      throw error;
    }
  }

  async login(body: any) {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');

    const { rows } = await this.pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    // Same error for wrong email and wrong password, so emails can't be guessed.
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return { message: 'Logged in', data: this.withToken(user) };
  }

  private withToken(user: { id: string; name: string; email: string }) {
    const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET!, { expiresIn: '7d' });
    return { token, user: { id: user.id, name: user.name, email: user.email } };
  }
}
