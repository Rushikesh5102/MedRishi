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
  createOrganizationSchema,
  createPlatformUserSchema,
  loginSchema,
  updateOrganizationStatusSchema,
  type AuditQueryInput,
  type CreateOrganizationInput,
  type CreatePlatformUserInput,
  type LoginInput,
  type UpdateOrganizationStatusInput,
} from '@medrishi/validation';
import { z } from 'zod';
import { APP_CONFIG } from '../config/app-config.module.js';
import { ZodValidationPipe } from '../../common/http-pipeline.js';
import { PlatformAuthService } from './platform-auth.service.js';
import { PlatformControlService } from './platform-control.service.js';
import { PlatformJwtGuard, PlatformRoleGuard, RequirePlatformRoles, type PlatformRequest } from './platform.guards.js';

const PLATFORM_REFRESH_COOKIE = 'medrishi_platform_refresh';

const orgListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['TRIAL', 'ACTIVE', 'SUSPENDED']).optional(),
  search: z.string().trim().max(100).optional(),
});

const mfaCodeSchema = z.object({
  totpCode: z.string().regex(/^\d{6}$/),
});

@Controller('platform')
export class PlatformController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppEnvConfig,
    private readonly authService: PlatformAuthService,
    private readonly controlService: PlatformControlService,
  ) {}

  private extractMeta(req: PlatformRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(PLATFORM_REFRESH_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.NODE_ENV === 'production',
      path: '/api/v1/platform/auth',
      maxAge: this.config.JWT_REFRESH_TTL_SECONDS * 1000,
    });
  }

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: PlatformRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      ...result.tokens,
      user: result.user,
    };
  }

  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: PlatformRequest, @Res({ passthrough: true }) res: Response) {
    const cookieToken = req.cookies?.[PLATFORM_REFRESH_COOKIE] as string | undefined;
    if (!cookieToken) {
      throw new UnauthorizedException({ code: 'MISSING_REFRESH_TOKEN', message: 'Refresh cookie missing' });
    }
    const result = await this.authService.refresh(cookieToken, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return result.tokens;
  }

  @Post('auth/logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(PlatformJwtGuard)
  async logout(@Req() req: PlatformRequest, @Res({ passthrough: true }) res: Response) {
    const user = req.platformUser!;
    await this.authService.logout(user.sid, user.sub, this.extractMeta(req));
    res.clearCookie(PLATFORM_REFRESH_COOKIE, { path: '/api/v1/platform/auth' });
    return { loggedOut: true };
  }

  @Get('auth/me')
  @UseGuards(PlatformJwtGuard)
  me(@Req() req: PlatformRequest) {
    return req.platformUser;
  }

  @Post('auth/mfa/setup')
  @UseGuards(PlatformJwtGuard)
  setupMfa(@Req() req: PlatformRequest) {
    return this.authService.setupMfa(req.platformUser!.sub);
  }

  @Post('auth/mfa/verify')
  @UseGuards(PlatformJwtGuard)
  enableMfa(
    @Body(new ZodValidationPipe(mfaCodeSchema)) body: { totpCode: string },
    @Req() req: PlatformRequest,
  ) {
    return this.authService.enableMfa(req.platformUser!.sub, body.totpCode, this.extractMeta(req));
  }

  @Get('dashboard')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  getDashboard() {
    return this.controlService.getDashboardOverview();
  }

  @Get('organizations')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  listOrganizations(@Query(new ZodValidationPipe(orgListQuerySchema)) query: z.infer<typeof orgListQuerySchema>) {
    return this.controlService.listOrganizations(query);
  }

  @Post('organizations')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  @RequirePlatformRoles('SUPER_ADMIN', 'PLATFORM_ENGINEER')
  createOrganization(
    @Body(new ZodValidationPipe(createOrganizationSchema)) body: CreateOrganizationInput,
    @Req() req: PlatformRequest,
  ) {
    return this.controlService.createOrganization(body, req.platformUser!.sub, this.extractMeta(req));
  }

  @Get('organizations/:id')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  getOrganization(@Param('id', ParseUUIDPipe) id: string) {
    return this.controlService.getOrganizationDetails(id);
  }

  @Patch('organizations/:id/status')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  @RequirePlatformRoles('SUPER_ADMIN', 'PLATFORM_ENGINEER')
  updateOrganizationStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrganizationStatusSchema)) body: UpdateOrganizationStatusInput,
    @Req() req: PlatformRequest,
  ) {
    return this.controlService.updateOrganizationStatus(id, body, req.platformUser!.sub, this.extractMeta(req));
  }

  @Get('users')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  @RequirePlatformRoles('SUPER_ADMIN')
  listPlatformUsers() {
    return this.controlService.listPlatformUsers();
  }

  @Post('users')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  @RequirePlatformRoles('SUPER_ADMIN')
  createPlatformUser(
    @Body(new ZodValidationPipe(createPlatformUserSchema)) body: CreatePlatformUserInput,
    @Req() req: PlatformRequest,
  ) {
    return this.controlService.createPlatformUser(body, req.platformUser!.sub, this.extractMeta(req));
  }

  @Get('audit-logs')
  @UseGuards(PlatformJwtGuard, PlatformRoleGuard)
  listAuditLogs(@Query(new ZodValidationPipe(auditQuerySchema)) query: AuditQueryInput) {
    return this.controlService.listAuditLogs(query);
  }
}
