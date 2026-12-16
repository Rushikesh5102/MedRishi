import { Prisma, PrismaClient } from '@prisma/client';

export { Prisma, PrismaClient };
export * from '@prisma/client';

export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

/**
 * Executes a callback inside a PostgreSQL transaction with transaction-scoped RLS context.
 * Because `set_config(..., true)` is local to the transaction, pooled connections never leak tenant state.
 */
export async function withTenantRls<T>(
  prisma: PrismaClient,
  organizationId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  branchId?: string | null,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_organization_id', ${organizationId}, true), set_config('app.current_branch_id', ${branchId ?? ''}, true)`;
    return fn(tx);
  });
}
