import { Controller, Get, HttpException, HttpStatus, Module } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.module.js';
import { RedisService } from '../redis/redis.module.js';

@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok', service: 'medrishi-api', uptimeSeconds: Math.floor(process.uptime()) };
  }

  @Get('ready')
  async ready() {
    const checks: Record<string, { status: string; latencyMs?: number }> = {};

    const dbStart = Date.now();
    try {
      await this.prisma.client.$queryRaw`SELECT 1`;
      checks.postgres = { status: 'up', latencyMs: Date.now() - dbStart };
    } catch {
      checks.postgres = { status: 'down' };
    }

    const redisStart = Date.now();
    try {
      const ok = await this.redis.ping();
      checks.redis = { status: ok ? 'up' : 'down', latencyMs: Date.now() - redisStart };
    } catch {
      checks.redis = { status: 'down' };
    }

    const allUp = checks.postgres.status === 'up' && checks.redis.status === 'up';
    if (!allUp) {
      throw new HttpException(
        { code: 'SERVICE_UNAVAILABLE', message: 'One or more backing dependencies are unavailable', details: [checks] },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    return { status: 'ready', checks };
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
