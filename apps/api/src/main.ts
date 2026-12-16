import 'dotenv/config';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.factory.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = configureApp(app);
  await app.listen(config.APP_PORT);
  Logger.log(`MedRishi API listening on http://localhost:${config.APP_PORT}/api/v1`, 'Bootstrap');
}

bootstrap().catch((err) => {
  console.error('Failed to bootstrap MedRishi API:', err);
  process.exit(1);
});
