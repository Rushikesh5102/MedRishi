import { Global, Inject, Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import type { AppEnvConfig } from '@medrishi/config';
import { Redis } from 'ioredis';
import { APP_CONFIG } from '../config/app-config.module.js';

@Injectable()
export class RedisService implements OnModuleDestroy {
  public readonly client: Redis;

  constructor(@Inject(APP_CONFIG) config: AppEnvConfig) {
    this.client = new Redis(config.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: false,
    });
  }

  async ping(): Promise<boolean> {
    const res = await this.client.ping();
    return res === 'PONG';
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
