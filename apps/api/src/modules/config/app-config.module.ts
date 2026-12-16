import { Global, Module } from '@nestjs/common';
import { AppEnvConfig, parseEnvConfig } from '@medrishi/config';

export const APP_CONFIG = Symbol('APP_CONFIG');

@Global()
@Module({
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: (): AppEnvConfig => parseEnvConfig(process.env),
    },
  ],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
