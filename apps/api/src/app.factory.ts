import { ForbiddenException, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { AppEnvConfig } from '@medrishi/config';
import { APP_CONFIG } from './modules/config/app-config.module.js';

export function configureApp(app: INestApplication): AppEnvConfig {
  const config = app.get<AppEnvConfig>(APP_CONFIG);

  app.setGlobalPrefix('api/v1');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  app.use(cookieParser());

  const allowedOrigins = config.CORS_ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(
          new ForbiddenException({
            code: 'CORS_ORIGIN_BLOCKED',
            message: `Origin ${origin} blocked by CORS policy`,
          }),
        );
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Branch-Id', 'X-Request-Id', 'Idempotency-Key'],
  });

  app.enableShutdownHooks();
  return config;
}
