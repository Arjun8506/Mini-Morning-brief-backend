import type { INestApplication } from '@nestjs/common';

// Settings shared by the normal server (main.ts) and the Vercel function (api/index.js).
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.FRONTEND_URL ?? 'http://localhost:3000', credentials: true });
}
