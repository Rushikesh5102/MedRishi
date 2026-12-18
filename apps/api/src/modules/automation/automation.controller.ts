import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  approveDocumentToGrnSchema,
  createPrescriptionSchema,
  inboundEmailWebhookSchema,
  sendWhatsAppMessageSchema,
  updateEmailForwardingSchema,
  verifyPrescriptionSchema,
  whatsAppInboundWebhookSchema,
  type ApproveDocumentToGrnInput,
  type CreatePrescriptionInput,
  type InboundEmailWebhookInput,
  type SendWhatsAppMessageInput,
  type UpdateEmailForwardingInput,
  type VerifyPrescriptionInput,
  type WhatsAppInboundWebhookInput,
} from '@medrishi/validation';
import { z } from 'zod';
import { ZodValidationPipe } from '../../common/http-pipeline.js';
import {
  BranchAccessGuard,
  PermissionsGuard,
  RequireBranchScope,
  RequirePermissions,
  TenantContextGuard,
  type TenantRequest,
} from '../tenant/tenant.guards.js';
import { DocumentIntelligenceService } from './document-intelligence.service.js';
import { PrescriptionService } from './prescription.service.js';
import { IntegrationsService } from './integrations.service.js';

const uploadDocumentPayloadSchema = z.object({
  documentType: z
    .enum(['PURCHASE_INVOICE', 'PRESCRIPTION', 'DELIVERY_NOTE', 'SUPPLIER_STATEMENT', 'PAYMENT_RECEIPT'])
    .default('PURCHASE_INVOICE'),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(3).max(100).default('text/csv'),
  contentBase64: z.string().min(4).max(14_000_000),
});

@Controller('app')
@UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
export class AutomationController {
  constructor(
    private readonly docService: DocumentIntelligenceService,
    private readonly rxService: PrescriptionService,
    private readonly integrationsService: IntegrationsService,
  ) {}

  private extractMeta(req: TenantRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  // --- DOCUMENT INTELLIGENCE ---

  @Get('documents/jobs')
  @RequireBranchScope()
  @RequirePermissions('purchase.view')
  listDocumentJobs(@Req() req: TenantRequest) {
    return this.docService.listJobs(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Post('documents/ingest')
  @RequireBranchScope()
  @RequirePermissions('purchase.create')
  ingestDocument(
    @Body(new ZodValidationPipe(uploadDocumentPayloadSchema)) body: z.infer<typeof uploadDocumentPayloadSchema>,
    @Req() req: TenantRequest,
  ) {
    return this.docService.ingestDocument(
      req.tenantProfile!,
      req.activeBranchId!,
      {
        documentType: body.documentType,
        sourceChannel: 'MANUAL_UPLOAD',
        fileName: body.fileName,
        mimeType: body.mimeType,
        contentBuffer: Buffer.from(body.contentBase64, 'base64'),
      },
      this.extractMeta(req),
    );
  }

  @Post('documents/jobs/:id/approve-to-grn')
  @RequireBranchScope()
  @RequirePermissions('purchase.approve')
  approveToGrn(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(approveDocumentToGrnSchema)) body: ApproveDocumentToGrnInput,
    @Req() req: TenantRequest,
  ) {
    return this.docService.approveToGrn(
      req.tenantProfile!,
      req.activeBranchId!,
      id,
      body,
      this.extractMeta(req),
    );
  }

  // --- PRESCRIPTIONS ---

  @Get('prescriptions')
  @RequireBranchScope()
  @RequirePermissions('sales.view')
  listPrescriptions(@Req() req: TenantRequest) {
    return this.rxService.listPrescriptions(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Post('prescriptions')
  @RequireBranchScope()
  @RequirePermissions('sales.create')
  createPrescription(
    @Body(new ZodValidationPipe(createPrescriptionSchema)) body: CreatePrescriptionInput,
    @Req() req: TenantRequest,
  ) {
    return this.rxService.createPrescription(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      this.extractMeta(req),
    );
  }

  @Patch('prescriptions/:id/verify')
  @RequireBranchScope()
  @RequirePermissions('sales.create')
  verifyPrescription(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(verifyPrescriptionSchema)) body: VerifyPrescriptionInput,
    @Req() req: TenantRequest,
  ) {
    return this.rxService.verifyPrescription(
      req.tenantProfile!,
      req.activeBranchId!,
      id,
      body,
      this.extractMeta(req),
    );
  }

  // --- EMAIL & GMAIL ---

  @Get('integrations/email')
  @RequireBranchScope()
  @RequirePermissions('settings.manage')
  getEmailConfig(@Req() req: TenantRequest) {
    return this.integrationsService.getOrCreateEmailConfig(
      req.tenantProfile!.organizationId,
      req.activeBranchId!,
    );
  }

  @Patch('integrations/email/forwarding')
  @RequireBranchScope()
  @RequirePermissions('settings.manage')
  updateForwarding(
    @Body(new ZodValidationPipe(updateEmailForwardingSchema)) body: UpdateEmailForwardingInput,
    @Req() req: TenantRequest,
  ) {
    return this.integrationsService.updateForwardingDomains(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      this.extractMeta(req),
    );
  }

  @Post('integrations/email/inbound')
  @RequireBranchScope()
  @RequirePermissions('purchase.create')
  handleInboundEmail(
    @Body(new ZodValidationPipe(inboundEmailWebhookSchema)) body: InboundEmailWebhookInput,
    @Req() req: TenantRequest,
  ) {
    return this.integrationsService.handleInboundForwardedEmail(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      this.extractMeta(req),
    );
  }

  @Get('integrations/gmail/oauth-url')
  @RequireBranchScope()
  @RequirePermissions('settings.manage')
  getGmailOAuthUrl(@Req() req: TenantRequest) {
    return this.integrationsService.getGmailOAuthUrl(req.activeBranchId!);
  }

  @Delete('integrations/gmail/disconnect')
  @RequireBranchScope()
  @RequirePermissions('settings.manage')
  disconnectGmail(@Req() req: TenantRequest) {
    return this.integrationsService.disconnectGmail(
      req.tenantProfile!,
      req.activeBranchId!,
      this.extractMeta(req),
    );
  }

  // --- WHATSAPP ---

  @Get('integrations/whatsapp/status')
  @RequirePermissions('sales.view')
  getWhatsAppStatus() {
    return this.integrationsService.getWhatsAppStatus();
  }

  @Get('integrations/whatsapp/logs')
  @RequirePermissions('sales.view')
  listWhatsAppLogs(@Req() req: TenantRequest) {
    return this.integrationsService.listWhatsAppLogs(req.tenantProfile!.organizationId);
  }

  @Post('integrations/whatsapp/send')
  @RequirePermissions('sales.create')
  sendWhatsApp(
    @Body(new ZodValidationPipe(sendWhatsAppMessageSchema)) body: SendWhatsAppMessageInput,
    @Req() req: TenantRequest,
  ) {
    return this.integrationsService.sendWhatsAppMessage(req.tenantProfile!, body, this.extractMeta(req));
  }

  @Post('integrations/whatsapp/webhook')
  @RequirePermissions('sales.create')
  handleWhatsAppOptOut(
    @Body(new ZodValidationPipe(whatsAppInboundWebhookSchema)) body: WhatsAppInboundWebhookInput,
    @Req() req: TenantRequest,
  ) {
    return this.integrationsService.handleWhatsAppOptOutWebhook(
      req.tenantProfile!,
      body,
      this.extractMeta(req),
    );
  }
}
