import { Cactus, CactusEvents, isCactusNativeAvailable } from '@/modules/cactus-native';
import type { ModelRole } from '@/types/pocket';

export interface CactusChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  images?: string[];
  audio?: string[];
}

export interface CactusFunctionCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface CactusCompletionResult {
  success: boolean;
  response: string;
  thinking?: string;
  functionCalls: CactusFunctionCall[];
  totalTokens?: number;
  decodeTps?: number;
  prefillTps?: number;
  ttftMs?: number;
}

export interface CactusTranscriptionResult {
  success: boolean;
  text: string;
  language?: string;
}

interface LoadedSlot {
  modelId: string;
  modelPath: string;
  handle: string;
}

const activeSlots = new Map<ModelRole, LoadedSlot>();

function parseCactusJson(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { success: true, response: raw };
  }
}

export const CactusRuntime = {
  isAvailable(): boolean {
    return isCactusNativeAvailable();
  },

  getLoadedModelId(role: ModelRole): string | null {
    return activeSlots.get(role)?.modelId ?? null;
  },

  async ensureLoaded(role: ModelRole, modelId: string, modelPath: string): Promise<string> {
    if (!Cactus) {
      throw new Error('Cactus native engine is unavailable in this runtime.');
    }

    const existing = activeSlots.get(role);
    if (existing && existing.modelId === modelId && existing.modelPath === modelPath) {
      return existing.handle;
    }

    // Memory conservation: unload previous model in this role, and if switching between chat & vision
    // unload the sibling heavy model so mid-range phones don't OOM.
    if (existing) {
      await Cactus.destroy(existing.handle).catch(() => {});
      activeSlots.delete(role);
    }
    if (role === 'chat' || role === 'vision') {
      const siblingRole: ModelRole = role === 'chat' ? 'vision' : 'chat';
      const sibling = activeSlots.get(siblingRole);
      if (sibling) {
        await Cactus.destroy(sibling.handle).catch(() => {});
        activeSlots.delete(siblingRole);
      }
    }

    const handle = await Cactus.init(modelPath, null, false);
    activeSlots.set(role, { modelId, modelPath, handle });
    return handle;
  },

  async unload(role: ModelRole): Promise<void> {
    const existing = activeSlots.get(role);
    if (existing && Cactus) {
      await Cactus.destroy(existing.handle).catch(() => {});
      activeSlots.delete(role);
    }
  },

  async unloadAll(): Promise<void> {
    for (const role of Array.from(activeSlots.keys())) {
      await this.unload(role);
    }
  },

  async complete(params: {
    role: 'chat' | 'vision';
    modelId: string;
    modelPath: string;
    messages: CactusChatMessage[];
    toolsJson?: string | null;
    maxTokens?: number;
    temperature?: number;
    onToken?: (token: string) => void;
  }): Promise<CactusCompletionResult> {
    if (!Cactus) {
      throw new Error('Cactus native engine is unavailable in this runtime.');
    }

    const handle = await this.ensureLoaded(params.role, params.modelId, params.modelPath);
    const subscription =
      params.onToken && CactusEvents
        ? CactusEvents.addListener('onToken', (evt: { token?: string }) => {
            if (evt?.token) params.onToken?.(evt.token);
          })
        : null;

    try {
      const optionsJson = JSON.stringify({
        max_tokens: params.maxTokens ?? 512,
        temperature: params.temperature ?? 0.35,
      });

      const raw = await Cactus.complete(
        handle,
        JSON.stringify(params.messages),
        optionsJson,
        params.toolsJson ?? null,
        null,
        Boolean(params.onToken),
      );

      const data = parseCactusJson(raw);
      const rawCalls = Array.isArray(data.function_calls) ? data.function_calls : [];
      const functionCalls: CactusFunctionCall[] = rawCalls
        .map((c) => {
          if (!c || typeof c !== 'object') return null;
          const rec = c as Record<string, unknown>;
          const name = typeof rec.name === 'string' ? rec.name : '';
          let args: Record<string, unknown> = {};
          if (typeof rec.arguments === 'string') {
            try {
              args = JSON.parse(rec.arguments) as Record<string, unknown>;
            } catch {
              args = {};
            }
          } else if (rec.arguments && typeof rec.arguments === 'object') {
            args = rec.arguments as Record<string, unknown>;
          }
          return name ? { name, arguments: args } : null;
        })
        .filter((x): x is CactusFunctionCall => x !== null);

      return {
        success: data.success !== false,
        response: typeof data.response === 'string' ? data.response : '',
        thinking: typeof data.thinking === 'string' ? data.thinking : undefined,
        functionCalls,
        totalTokens: typeof data.total_tokens === 'number' ? data.total_tokens : undefined,
        decodeTps: typeof data.decode_tps === 'number' ? data.decode_tps : undefined,
        prefillTps: typeof data.prefill_tps === 'number' ? data.prefill_tps : undefined,
        ttftMs:
          typeof data.time_to_first_token_ms === 'number'
            ? data.time_to_first_token_ms
            : typeof data.ttft_ms === 'number'
              ? data.ttft_ms
              : undefined,
      };
    } finally {
      subscription?.remove();
      await Cactus.reset(handle).catch(() => {});
    }
  },

  async transcribe(params: {
    modelId: string;
    modelPath: string;
    audioPath: string;
    language?: string;
  }): Promise<CactusTranscriptionResult> {
    if (!Cactus) {
      throw new Error('Cactus native engine is unavailable in this runtime.');
    }

    const handle = await this.ensureLoaded('speech', params.modelId, params.modelPath);
    const optionsJson = params.language ? JSON.stringify({ language: params.language }) : null;
    const raw = await Cactus.transcribe(handle, params.audioPath, null, optionsJson, null);
    const data = parseCactusJson(raw);

    return {
      success: data.success !== false,
      text:
        typeof data.response === 'string'
          ? data.response
          : typeof data.text === 'string'
            ? data.text
            : '',
      language: typeof data.language === 'string' ? data.language : params.language,
    };
  },

  async embed(params: {
    modelId: string;
    modelPath: string;
    text: string;
  }): Promise<number[] | null> {
    if (!Cactus) return null;
    try {
      const handle = await this.ensureLoaded('embedding', params.modelId, params.modelPath);
      return await Cactus.embed(handle, params.text, true);
    } catch (err) {
      console.warn('[CactusRuntime] Embedding failed:', err);
      return null;
    }
  },
};
