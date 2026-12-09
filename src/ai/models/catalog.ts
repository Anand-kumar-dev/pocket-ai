import { Platform } from 'react-native';

import type { DeviceProfile, ModelCatalogItem } from '@/types/pocket';

const isApple = Platform.OS === 'ios' || Platform.OS === 'macos';

export const MODEL_CATALOG: ModelCatalogItem[] = [
  {
    id: 'lfm2.5-350m-int4',
    name: 'LFM2.5 350M (INT4)',
    family: 'LiquidAI LFM2.5',
    role: 'chat',
    description:
      'Ultra-lightweight on-device assistant model (~140 tok/s single-core). Best default for mid-range phones.',
    repoId: 'Cactus-Compute/LFM2.5-350M',
    downloadUrl:
      'https://huggingface.co/Cactus-Compute/LFM2.5-350M/resolve/main/weights/lfm2.5-350m-int4.zip',
    fileName: 'lfm2.5-350m-int4.zip',
    archiveFormat: 'zip',
    sizeMb: 210,
    minRamGb: 3,
    supportsTools: true,
    supportsVision: false,
    supportsAudio: false,
    supportsStreaming: true,
    recommendedProfile: 'light',
  },
  {
    id: 'qwen3.5-0.8b-int4',
    name: 'Qwen 3.5 0.8B (INT4)',
    family: 'Qwen 3.5',
    role: 'chat',
    description:
      'Strong multi-step reasoning and tool-calling quality in a compact 0.8B footprint.',
    repoId: 'Cactus-Compute/Qwen3.5-0.8B',
    downloadUrl:
      'https://huggingface.co/Cactus-Compute/Qwen3.5-0.8B/resolve/main/weights/qwen3.5-0.8b-int4.zip',
    fileName: 'qwen3.5-0.8b-int4.zip',
    archiveFormat: 'zip',
    sizeMb: 480,
    minRamGb: 4,
    supportsTools: true,
    supportsVision: false,
    supportsAudio: false,
    supportsStreaming: true,
    recommendedProfile: 'balanced',
  },
  {
    id: 'gemma-4-e2b-it-int4',
    name: 'Gemma 4 E2B IT (INT4)',
    family: 'Google Gemma 4',
    role: 'chat',
    description:
      'Flagship multimodal model supporting reasoning, vision, and native audio understanding offline.',
    repoId: 'Cactus-Compute/gemma-4-E2B-it',
    downloadUrl: isApple
      ? 'https://huggingface.co/Cactus-Compute/gemma-4-E2B-it/resolve/main/weights/gemma-4-e2b-it-int4-apple.zip'
      : 'https://huggingface.co/Cactus-Compute/gemma-4-E2B-it/resolve/main/weights/gemma-4-e2b-it-int4.zip',
    fileName: isApple ? 'gemma-4-e2b-it-int4-apple.zip' : 'gemma-4-e2b-it-int4.zip',
    archiveFormat: 'zip',
    sizeMb: 1450,
    minRamGb: 6,
    supportsTools: true,
    supportsVision: true,
    supportsAudio: true,
    supportsStreaming: true,
    recommendedProfile: 'performance',
  },
  {
    id: 'lfm2-vl-450m-int4',
    name: 'LFM2-VL 450M (Vision)',
    family: 'LiquidAI VLM',
    role: 'vision',
    description:
      'Compact vision-language model for inspecting camera photos, receipts, and documents offline.',
    repoId: 'Cactus-Compute/LFM2-VL-450M',
    downloadUrl: isApple
      ? 'https://huggingface.co/Cactus-Compute/LFM2-VL-450M/resolve/main/weights/lfm2-vl-450m-int4-apple.zip'
      : 'https://huggingface.co/Cactus-Compute/LFM2-VL-450M/resolve/main/weights/lfm2-vl-450m-int4.zip',
    fileName: isApple ? 'lfm2-vl-450m-int4-apple.zip' : 'lfm2-vl-450m-int4.zip',
    archiveFormat: 'zip',
    sizeMb: 320,
    minRamGb: 4,
    supportsTools: false,
    supportsVision: true,
    supportsAudio: false,
    supportsStreaming: true,
    recommendedProfile: 'light',
  },
  {
    id: 'moonshine-base-int4',
    name: 'Moonshine Base (Speech)',
    family: 'Moonshine STT',
    role: 'speech',
    description:
      'Fast on-device speech-to-text model for hands-free voice commands with minimal battery drain.',
    repoId: 'Cactus-Compute/moonshine-base',
    downloadUrl: isApple
      ? 'https://huggingface.co/Cactus-Compute/moonshine-base/resolve/main/weights/moonshine-base-int4-apple.zip'
      : 'https://huggingface.co/Cactus-Compute/moonshine-base/resolve/main/weights/moonshine-base-int4.zip',
    fileName: isApple ? 'moonshine-base-int4-apple.zip' : 'moonshine-base-int4.zip',
    archiveFormat: 'zip',
    sizeMb: 95,
    minRamGb: 2,
    supportsTools: false,
    supportsVision: false,
    supportsAudio: true,
    supportsStreaming: false,
    recommendedProfile: 'light',
  },
  {
    id: 'whisper-small-int4',
    name: 'Whisper Small (Speech)',
    family: 'OpenAI Whisper',
    role: 'speech',
    description:
      'Higher-accuracy multilingual offline transcription for longer voice notes.',
    repoId: 'Cactus-Compute/whisper-small',
    downloadUrl: isApple
      ? 'https://huggingface.co/Cactus-Compute/whisper-small/resolve/main/weights/whisper-small-int4-apple.zip'
      : 'https://huggingface.co/Cactus-Compute/whisper-small/resolve/main/weights/whisper-small-int4.zip',
    fileName: isApple ? 'whisper-small-int4-apple.zip' : 'whisper-small-int4.zip',
    archiveFormat: 'zip',
    sizeMb: 185,
    minRamGb: 3,
    supportsTools: false,
    supportsVision: false,
    supportsAudio: true,
    supportsStreaming: true,
    recommendedProfile: 'balanced',
  },
  {
    id: 'nomic-embed-v2-moe-int4',
    name: 'Nomic Embed v2 (Vectors)',
    family: 'Nomic Embed',
    role: 'embedding',
    description:
      'Generates dense semantic vectors locally for meaning-based memory and note retrieval.',
    repoId: 'Cactus-Compute/nomic-embed-text-v2-moe',
    downloadUrl:
      'https://huggingface.co/Cactus-Compute/nomic-embed-text-v2-moe/resolve/main/weights/nomic-embed-text-v2-moe-int4.zip',
    fileName: 'nomic-embed-text-v2-moe-int4.zip',
    archiveFormat: 'zip',
    sizeMb: 160,
    minRamGb: 3,
    supportsTools: false,
    supportsVision: false,
    supportsAudio: false,
    supportsStreaming: false,
    recommendedProfile: 'balanced',
  },
];

export function recommendProfile(totalMemoryBytes: number | null | undefined): DeviceProfile {
  if (!totalMemoryBytes) return 'balanced';
  const gb = totalMemoryBytes / (1024 ** 3);
  if (gb < 4.5) return 'light';
  if (gb < 7.5) return 'balanced';
  return 'performance';
}
