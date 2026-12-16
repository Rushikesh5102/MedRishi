import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import type { AppEnvConfig } from '@medrishi/config';
import {
  auditQuerySchema,
  createBranchSchema,
  createEmployeeSchema,
  createRoleSchema,
  loginSchema,
  updateRolePermissionsSchema,
  type AuditQueryInput,
  type CreateBranchInput,
  type CreateEmployeeInput,
  type CreateRoleInput,
  type LoginInput,
  type UpdateRolePermissionsInput,
} from '@medrishi/validation';
import { z } from 'zod';
import { APP_CONFIG } from '../config/app-config.module.js';
import { ZodValidationPipe } from '../../common/http-pipeline.js';
import { TenantAuthService } from './tenant-auth.service.js';
import { TenantAdminService } from './tenant-admin.service.js';
import {
  BranchAccessGuard,
  PermissionsGuard,
  RequireBranchScope,
  RequirePermissions,
  TenantContextGuard,
  type TenantRequest,
} from './tenant.guards.js';

const TENANT_REFRESH_COOKIE = 'medrishi_tenant_refresh';

const mfaCodeSchema = z.object({
  totpCode: z.string().regex(/^\d{6}$/),
});

const employeeStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

@Controller('app')
export class TenantController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppEnvConfig,
    private readonly authService: TenantAuthService,
    private readonly adminService: TenantAdminService,
  ) {}

  private extractMeta(req: TenantRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(TENANT_REFRESH_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.NODE_ENV === 'production',
      path: '/api/v1/app/auth',
      maxAge: this.config.JWT_REFRESH_TTL_SECONDS * 1000,
    });
  }

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: TenantRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      ...result.tokens,
      profile: result.profile,
    };
  }

  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: TenantRequest, @Res({ passthrough: true }) res: Response) {
    const cookieToken = req.cookies?.[TENANT_REFRESH_COOKIE] as string | undefined;
    if (!cookieToken) {
      throw new UnauthorizedException({ code: 'MISSING_REFRESH_TOKEN', message: 'Refresh cookie missing' });
    }
    const result = await this.authService.refresh(cookieToken, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return result.tokens;
  }

  @Post('auth/logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(TenantContextGuard)
  async logout(@Req() req: TenantRequest, @Res({ passthrough: true }) res: Response) {
    const auth = req.tenantAuth!;
    await this.authService.logout(auth.sid, auth.sub, auth.orgId, this.extractMeta(req));
    res.clearCookie(TENANT_REFRESH_COOKIE, { path: '/api/v1/app/auth' });
    return { loggedOut: true };
  }

  @Get('auth/me')
  @UseGuards(TenantContextGuard)
  me(@Req() req: TenantRequest) {
    return req.tenantProfile;
  }

  @Post('auth/mfa/setup')
  @UseGuards(TenantContextGuard)
  setupMfa(@Req() req: TenantRequest) {
    const auth = req.tenantAuth!;
    return this.authService.setupMfa(auth.orgId, auth.sub);
  }

  @Post('auth/mfa/verify')
  @UseGuards(TenantContextGuard)
  enableMfa(
    @Body(new ZodValidationPipe(mfaCodeSchema)) body: { totpCode: string },
    @Req() req: TenantRequest,
  ) {
    const auth = req.tenantAuth!;
    return this.authService.enableMfa(auth.orgId, auth.sub, body.totpCode, this.extractMeta(req));
  }

  @Get('dashboard')
  @UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
  getDashboard(@Req() req: TenantRequest) {
    return this.adminService.getDashboard(req.tenantProfile!, req.activeBranchId ?? null);
  }

  @Get('branches')
  @UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
  listBranches(@Req() req: TenantRequest) {
    return this.adminService.listBranches(req.tenantProfile!);
  }

  @Get('branches/:branchId')
  @UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
  @RequireBranchScope()
  getBranch(@Param('branchId', ParseUUIDPipe) branchId: string, @Req() req: TenantRequest) {
    return this.adminService.getBranch(req.tenantProfile!, branchId);
  }

  @Post('branches')
  @UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
  @RequirePermissions('branches.manage')
  createBranch(
    @Body(new ZodValidationPipe(createBranchSchema)) body: CreateBranchInput,
    @Req() req: TenantRequest,
  ) {
    return this.adminService.createBranch(req.tenantProfile!, body, this.extractMeta(req));
  }

  @Get('roles')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('roles.manage')
  listRoles(@Req() req: TenantRequest) {
    return this.adminService.listRolesAndPermissions(req.tenantProfile!.organizationId);
  }

  @Post('roles')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('roles.manage')
  createRole(
    @Body(new ZodValidationPipe(createRoleSchema)) body: CreateRoleInput,
    @Req() req: TenantRequest,
  ) {
    return this.adminService.createCustomRole(req.tenantProfile!, body, this.extractMeta(req));
  }

  @Patch('roles/:id/permissions')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('roles.manage')
  updateRolePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateRolePermissionsSchema)) body: UpdateRolePermissionsInput,
    @Req() req: TenantRequest,
  ) {
    return this.adminService.updateRolePermissions(req.tenantProfile!, id, body, this.extractMeta(req));
  }

  @Get('employees')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('employees.manage')
  listEmployees(@Req() req: TenantRequest) {
    return this.adminService.listEmployees(req.tenantProfile!);
  }

  @Post('employees')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('employees.manage')
  createEmployee(
    @Body(new ZodValidationPipe(createEmployeeSchema)) body: CreateEmployeeInput,
    @Req() req: TenantRequest,
  ) {
    return this.adminService.createEmployee(req.tenantProfile!, body, this.extractMeta(req));
  }

  @Patch('employees/:id/status')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('employees.manage')
  updateEmployeeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(employeeStatusSchema)) body: { status: 'ACTIVE' | 'INACTIVE' },
    @Req() req: TenantRequest,
  ) {
    return this.adminService.updateEmployeeStatus(req.tenantProfile!, id, body.status, this.extractMeta(req));
  }

  @Get('audit-logs')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('audit.view')
  listAuditLogs(
    @Query(new ZodValidationPipe(auditQuerySchema)) query: AuditQueryInput,
    @Req() req: TenantRequest,
  ) {
    return this.adminService.listAuditLogs(req.tenantProfile!.organizationId, query);
  }
}
