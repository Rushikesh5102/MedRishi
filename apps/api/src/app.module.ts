import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG, AppConfigModule } from './modules/config/app-config.module.js';
import type { AppEnvConfig } from '@medrishi/config';
import { PrismaModule } from './modules/prisma/prisma.module.js';
import { RedisModule } from './modules/redis/redis.module.js';
import { CryptoModule } from './modules/crypto/crypto.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { PlatformModule } from './modules/platform/platform.module.js';
import { TenantModule } from './modules/tenant/tenant.module.js';
import { PharmacyModule } from './modules/pharmacy/pharmacy.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { AutomationModule } from './modules/automation/automation.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { MigrationModule } from './modules/migration/migration.module.js';
import { PublicPortalModule } from './modules/public-portal/public-portal.module.js';
import {
  AllExceptionsFilter,
  CorrelationIdMiddleware,
  ResponseEnvelopeInterceptor,
} from './common/http-pipeline.js';

@Module({
  imports: [
    AppConfigModule,
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppEnvConfig) => [
        {
          ttl: config.RATE_LIMIT_TTL_SECONDS * 1000,
          limit: config.RATE_LIMIT_MAX_REQUESTS,
        },
      ],
    }),
    PrismaModule,
    RedisModule,
    CryptoModule,
    AuditModule,
    HealthModule,
    PlatformModule,
    TenantModule,
    PharmacyModule,
    CatalogModule,
    AutomationModule,
    AiModule,
    MigrationModule,
    PublicPortalModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
