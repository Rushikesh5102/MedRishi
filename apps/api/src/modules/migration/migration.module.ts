import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module.js';
import { MigrationService } from './migration.service.js';
import { MigrationController } from './migration.controller.js';
import { MigrationAgentController } from './migration-agent.controller.js';

@Module({
  imports: [TenantModule],
  controllers: [MigrationController, MigrationAgentController],
  providers: [MigrationService],
  exports: [MigrationService],
})
export class MigrationModule {}
