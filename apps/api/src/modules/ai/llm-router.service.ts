import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AppEnvConfig } from '@medrishi/config';
import type { AiProviderMode, AiQueryIntent } from '@medrishi/types';
import { APP_CONFIG } from '../config/app-config.module.js';

@Injectable()
export class LlmRouterService {
  private readonly logger = new Logger(LlmRouterService.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppEnvConfig) {}

  getProviderStatus(): {
    configuredProvider: AiProviderMode;
    externalLlmEnabled: boolean;
    modelName: string;
  } {
    const mode = this.config.AI_PROVIDER;
    const hasKey =
      (mode === 'OPENAI' && Boolean(this.config.OPENAI_API_KEY)) ||
      (mode === 'ANTHROPIC' && Boolean(this.config.ANTHROPIC_API_KEY)) ||
      (mode === 'GEMINI' && Boolean(this.config.GEMINI_API_KEY)) ||
      (mode === 'LOCAL_VLLM' && Boolean(this.config.AI_BASE_URL));

    return {
      configuredProvider: hasKey ? mode : 'DETERMINISTIC_LOCAL',
      externalLlmEnabled: hasKey,
      modelName: hasKey ? this.config.AI_MODEL ?? 'default' : 'deterministic-sql-rag-v1',
    };
  }

  /**
   * Synthesizes a natural-language summary strictly grounded in verified
   * SQL/catalog facts. Falls back deterministically if no external LLM is
   * configured or if the upstream provider fails or times out.
   */
  async synthesizeGroundedAnswer(params: {
    query: string;
    intent: AiQueryIntent;
    factsJson: unknown;
    fallbackAnswer: string;
  }): Promise<{ providerUsed: AiProviderMode; text: string }> {
    const status = this.getProviderStatus();
    if (!status.externalLlmEnabled) {
      return { providerUsed: 'DETERMINISTIC_LOCAL', text: params.fallbackAnswer };
    }

    const systemPrompt =
      'You are MedRishi, a read-only Indian pharmacy intelligence assistant. ' +
      'Summarize ONLY the verified JSON facts provided. Never invent medicine compositions, ' +
      'prices, stock quantities, or regulatory approvals. Never prescribe or recommend self-medication.';

    const userPrompt = `User Question: ${params.query}\nIntent: ${params.intent}\nVerified Facts:\n${JSON.stringify(params.factsJson).slice(0, 6000)}`;

    try {
      if (status.configuredProvider === 'OPENAI' || status.configuredProvider === 'LOCAL_VLLM') {
        const baseUrl =
          status.configuredProvider === 'LOCAL_VLLM'
            ? this.config.AI_BASE_URL!.replace(/\/$/, '')
            : 'https://api.openai.com/v1';
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(this.config.OPENAI_API_KEY
              ? { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` }
              : {}),
          },
          body: JSON.stringify({
            model: this.config.AI_MODEL ?? 'gpt-4o-mini',
            temperature: 0.1,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          throw new Error(`LLM HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content?.trim();
        if (content) {
          return { providerUsed: status.configuredProvider, text: content };
        }
      }
    } catch (err) {
      this.logger.warn(`External LLM fallback to DETERMINISTIC_LOCAL: ${(err as Error).message}`);
    }

    return { providerUsed: 'DETERMINISTIC_LOCAL', text: params.fallbackAnswer };
  }
}
