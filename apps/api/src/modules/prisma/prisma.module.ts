import { Global, Inject, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { AppEnvConfig } from '@medrishi/config';
import { Prisma, PrismaClient, createPrismaClient, withTenantRls } from '@medrishi/db';
import { APP_CONFIG } from '../config/app-config.module.js';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  public readonly client: PrismaClient;

  constructor(@Inject(APP_CONFIG) config: AppEnvConfig) {
    this.client = createPrismaClient(config.DATABASE_URL);
  }

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }

  withTenant<T>(
    organizationId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    branchId?: string | null,
  ): Promise<T> {
    return withTenantRls(this.client, organizationId, fn, branchId);
  }

  withPlatformAuditScope<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_audit_scope', 'PLATFORM', true)`;
      return fn(tx);
    });
  }

  withSystemAuditInsert<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.allow_system_audit_insert', 'true', true)`;
      return fn(tx);
    });
  }

  withCatalogCuration<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_catalog_curation', 'PLATFORM', true), set_config('app.current_audit_scope', 'PLATFORM', true)`;
      return fn(tx);
    });
  }
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
