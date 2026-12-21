import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { generateUuidV7 } from '@medrishi/shared';
import type { TenantSessionProfile } from '@medrishi/types';
import type {
  InboundEmailWebhookInput,
  SendWhatsAppMessageInput,
  UpdateEmailForwardingInput,
  WhatsAppInboundWebhookInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { CryptoService } from '../crypto/crypto.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';
import { DocumentIntelligenceService } from './document-intelligence.service.js';

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly docService: DocumentIntelligenceService,
  ) {}

  async getOrCreateEmailConfig(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      let cfg = await tx.emailIntegrationConfig.findUnique({ where: { branchId } });
      if (!cfg) {
        const token = createHmac('sha256', process.env.FIELD_ENCRYPTION_KEY ?? 'medrishi-dev')
          .update(`${organizationId}:${branchId}`)
          .digest('hex')
          .slice(0, 16);
        cfg = await tx.emailIntegrationConfig.create({
          data: {
            id: generateUuidV7(),
            organizationId,
            branchId,
            forwardingAddress: `invoices+${token}@ingest.medrishi.in`,
            forwardingToken: token,
            allowedSenderDomainsJson: [],
            gmailStatus: process.env.GOOGLE_OAUTH_CLIENT_ID ? 'READY_TO_CONNECT' : 'NOT_CONFIGURED',
          },
        });
      }

      return {
        branchId: cfg.branchId,
        forwardingAddress: cfg.forwardingAddress,
        allowedSenderDomains: cfg.allowedSenderDomainsJson as string[],
        gmailConnectedEmail: cfg.gmailConnectedEmail,
        gmailOAuthConfigured: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET),
        gmailStatus: cfg.gmailStatus,
        requiredGmailScope: 'https://www.googleapis.com/auth/gmail.readonly',
        lastSyncedAt: cfg.lastSyncedAt?.toISOString() ?? null,
      };
    });
  }

  async updateForwardingDomains(
    profile: TenantSessionProfile,
    branchId: string,
    input: UpdateEmailForwardingInput,
    meta: RequestMeta,
  ) {
    await this.getOrCreateEmailConfig(profile.organizationId, branchId);
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const updated = await tx.emailIntegrationConfig.update({
        where: { branchId },
        data: { allowedSenderDomainsJson: input.allowedSenderDomains },
      });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'EMAIL_FORWARDING_DOMAINS_UPDATED',
          resourceType: 'email_integration_config',
          resourceId: updated.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { allowedSenderDomains: input.allowedSenderDomains },
        },
        tx,
      );
      return {
        forwardingAddress: updated.forwardingAddress,
        allowedSenderDomains: updated.allowedSenderDomainsJson as string[],
      };
    });
  }

  async handleInboundForwardedEmail(
    profile: TenantSessionProfile,
    branchId: string,
    input: InboundEmailWebhookInput,
    meta: RequestMeta,
  ) {
    const cfg = await this.getOrCreateEmailConfig(profile.organizationId, branchId);
    if (input.recipientAddress.toLowerCase() !== cfg.forwardingAddress.toLowerCase()) {
      throw new ForbiddenException({
        code: 'FORWARDING_ADDRESS_MISMATCH',
        message: 'Recipient forwarding address does not match active branch',
      });
    }

    const senderDomain = input.senderEmail.split('@')[1]?.toLowerCase() ?? '';
    if (cfg.allowedSenderDomains.length > 0 && !cfg.allowedSenderDomains.includes(senderDomain)) {
      throw new ForbiddenException({
        code: 'SENDER_DOMAIN_NOT_ALLOWED',
        message: `Sender domain "${senderDomain}" is not in allowed distributor domains`,
      });
    }

    const contentBuffer = Buffer.from(input.attachmentBase64, 'base64');
    return this.docService.ingestDocument(
      profile,
      branchId,
      {
        documentType: 'PURCHASE_INVOICE',
        sourceChannel: 'EMAIL_FORWARD',
        fileName: input.attachmentFilename,
        mimeType: input.attachmentMimeType,
        contentBuffer,
        senderEmail: input.senderEmail,
      },
      meta,
    );
  }

  getGmailOAuthUrl(branchId: string) {
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
    const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
    if (!clientId || !redirectUri) {
      throw new ServiceUnavailableException({
        code: 'GMAIL_OAUTH_NOT_CONFIGURED',
        message:
          'Gmail OAuth requires GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, and CASA restricted-scope verification. Use Dedicated Invoice-Forwarding Email (Stage 1) until configured.',
      });
    }
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'https://www.googleapis.com/auth/gmail.readonly');
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('state', branchId);
    return { oauthUrl: url.toString(), scope: 'https://www.googleapis.com/auth/gmail.readonly' };
  }

  async disconnectGmail(profile: TenantSessionProfile, branchId: string, meta: RequestMeta) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const cfg = await tx.emailIntegrationConfig.findUnique({ where: { branchId } });
      if (!cfg) return { disconnected: true };

      await tx.emailIntegrationConfig.update({
        where: { branchId },
        data: {
          gmailConnectedEmail: null,
          gmailRefreshTokenEnc: null,
          gmailStatus: 'REVOKED',
        },
      });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'GMAIL_OAUTH_DISCONNECTED',
          resourceType: 'email_integration_config',
          resourceId: cfg.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return { disconnected: true };
    });
  }

  // --- WHATSAPP BUSINESS CLOUD API (DPDP CONSENT-GATED) ---

  getWhatsAppStatus() {
    const configured = Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
    );
    return {
      provider: 'META_WHATSAPP_CLOUD_API',
      status: configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      notes: configured
        ? 'WhatsApp Business Cloud API credentials detected.'
        : 'Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable live Meta Cloud API delivery.',
    };
  }

  async listWhatsAppLogs(organizationId: string) {
    return this.prisma.withTenant(organizationId, (tx) =>
      tx.whatsAppMessageLog.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async sendWhatsAppMessage(
    profile: TenantSessionProfile,
    input: SendWhatsAppMessageInput,
    meta: RequestMeta,
  ) {
    const outcome = await this.prisma.withTenant(profile.organizationId, async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, organizationId: profile.organizationId },
      });
      if (!customer) {
        return { kind: 'NOT_FOUND' as const };
      }

      const hasConsent =
        input.category === 'TRANSACTIONAL'
          ? customer.dpdpTransactionalConsent
          : customer.dpdpMarketingConsent;

      if (!hasConsent) {
        await tx.whatsAppMessageLog.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            customerId: customer.id,
            category: input.category,
            templateName: input.templateName,
            bodyPreview: input.bodyPreview,
            status: 'BLOCKED_NO_CONSENT',
            actorUserId: profile.userId,
          },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: profile.userId,
            organizationId: profile.organizationId,
            action: 'WHATSAPP_BLOCKED_DPDP_CONSENT',
            resourceType: 'customer',
            resourceId: customer.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { category: input.category },
          },
          tx,
        );
        return {
          kind: 'BLOCKED_NO_CONSENT' as const,
          message: `Customer has not granted DPDP ${input.category} consent`,
        };
      }

      const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
      if (!waToken || !phoneNumberId) {
        await tx.whatsAppMessageLog.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            customerId: customer.id,
            category: input.category,
            templateName: input.templateName,
            bodyPreview: input.bodyPreview,
            status: 'NOT_CONFIGURED',
            actorUserId: profile.userId,
          },
        });
        return {
          kind: 'NOT_CONFIGURED' as const,
          message: 'WhatsApp Cloud API credentials (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID) are not configured.',
        };
      }

      const recipientPhone = `91${this.crypto.decryptField(customer.phoneEncrypted)}`;
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipientPhone,
          type: 'template',
          template: { name: input.templateName, language: { code: 'en' } },
        }),
      });

      if (!res.ok) {
        await tx.whatsAppMessageLog.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            customerId: customer.id,
            category: input.category,
            templateName: input.templateName,
            bodyPreview: input.bodyPreview,
            status: 'FAILED',
            actorUserId: profile.userId,
          },
        });
        return {
          kind: 'FAILED' as const,
          message: `Meta WhatsApp API returned ${res.status}`,
        };
      }

      const data = (await res.json()) as { messages?: Array<{ id: string }> };
      const providerMessageId = data.messages?.[0]?.id ?? null;

      const log = await tx.whatsAppMessageLog.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          customerId: customer.id,
          category: input.category,
          templateName: input.templateName,
          bodyPreview: input.bodyPreview,
          status: 'SENT',
          providerMessageId,
          actorUserId: profile.userId,
        },
      });
      return { kind: 'SENT' as const, log };
    });

    if (outcome.kind === 'NOT_FOUND') {
      throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found' });
    }
    if (outcome.kind === 'BLOCKED_NO_CONSENT') {
      throw new ForbiddenException({ code: 'DPDP_CONSENT_REQUIRED', message: outcome.message });
    }
    if (outcome.kind === 'NOT_CONFIGURED') {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_NOT_CONFIGURED', message: outcome.message });
    }
    if (outcome.kind === 'FAILED') {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_DELIVERY_FAILED', message: outcome.message });
    }
    return outcome.log;
  }

  async handleWhatsAppOptOutWebhook(
    profile: TenantSessionProfile,
    input: WhatsAppInboundWebhookInput,
    meta: RequestMeta,
  ) {
    const normalized = input.messageText.trim().toUpperCase();
    if (normalized !== 'STOP' && normalized !== 'UNSUBSCRIBE') {
      return { processed: false, reason: 'Keyword not an opt-out command' };
    }

    const phoneHash = this.crypto.sha256Hex(input.fromPhone);
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const cust = await tx.customer.findUnique({
        where: { organizationId_phoneHash: { organizationId: profile.organizationId, phoneHash } },
      });
      if (!cust) {
        return { processed: false, reason: 'Customer not found' };
      }

      await tx.customer.update({
        where: { id: cust.id },
        data: { dpdpMarketingConsent: false, consentTimestamp: new Date() },
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          action: 'WHATSAPP_DPDP_OPT_OUT_PROCESSED',
          resourceType: 'customer',
          resourceId: cust.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { keyword: normalized },
        },
        tx,
      );
      return { processed: true, customerId: cust.id, dpdpMarketingConsent: false };
    });
  }
}
