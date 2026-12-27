import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { BriefModule } from './brief/brief.module.js';
import { DbModule } from './db/db.module.js';
import { InstrumentsModule } from './instruments/instruments.module.js';
import { WatchlistModule } from './watchlist/watchlist.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), DbModule, AuthModule, InstrumentsModule, WatchlistModule, BriefModule],
})
export class AppModule {}
