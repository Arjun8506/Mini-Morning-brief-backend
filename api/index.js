// Entry point for Vercel. Vercel runs this file as a serverless function,
// so instead of app.listen() we hand each request to the Nest app.
// It imports the compiled code in dist/, which `npm run build` creates.
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/app.setup.js';

let server; // kept between requests so Nest only starts once per warm function

async function getServer() {
  if (!server) {
    const app = await NestFactory.create(AppModule);
    configureApp(app);
    await app.init();
    server = app.getHttpAdapter().getInstance();
  }
  return server;
}

export default async function handler(req, res) {
  const app = await getServer();
  return app(req, res);
}
