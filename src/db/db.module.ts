import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';

export const PG_POOL = 'PG_POOL';

// One shared connection pool for the whole app. Inject it with @Inject(PG_POOL).
@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new pg.Pool({
          host: config.get('DB_HOST'),
          port: Number(config.get('DB_PORT')),
          user: config.get('DB_USER'),
          password: config.get('DB_PASS'),
          database: config.get('DB_NAME'),
          ssl: config.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : undefined,
        }),
    },
  ],
  exports: [PG_POOL],
})
export class DbModule {}
