import * as Speech from 'expo-speech';
import { AudioModule, IOSOutputFormat, AudioQuality, type RecordingOptions } from 'expo-audio';

import { CactusRuntime } from '@/ai/cactus/client';
import { ModelsRepo } from '@/database/repositories';

/**
 * 16 kHz mono Linear PCM recording preset tailored for Cactus Whisper / Moonshine STT.
 */
export const CACTUS_SPEECH_RECORDING_OPTIONS: RecordingOptions = {
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000,
  android: {
    extension: '.m4a',
    outputFormat: 'mpeg4',
    audioEncoder: 'aac',
    sampleRate: 16000,
  },
  ios: {
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.MEDIUM,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: 'audio/webm',
    bitsPerSecond: 128000,
  },
};

export async function ensureMicrophonePermission(): Promise<boolean> {
  const status = await AudioModule.requestRecordingPermissionsAsync();
  return status.granted;
}

export async function transcribeAudioOffline(audioUri: string): Promise<string> {
  const installed = await ModelsRepo.list();
  const speechModel =
    installed.find((m) => m.role === 'speech' && m.isActive) ??
    installed.find((m) => m.role === 'speech');

  if (!CactusRuntime.isAvailable()) {
    throw new Error('Offline speech transcription requires the Cactus dev build.');
  }
  if (!speechModel) {
    throw new Error('Download Moonshine Base or Whisper Small in the Models tab first.');
  }

  const localPath = audioUri.startsWith('file://')
    ? audioUri.slice('file://'.length)
    : audioUri;

  const result = await CactusRuntime.transcribe({
    modelId: speechModel.id,
    modelPath: speechModel.localPath,
    audioPath: localPath,
  });

  return result.text.trim();
}

export function speakOffline(text: string): void {
  const clean = text.trim();
  if (!clean) return;
  Speech.stop().catch(() => {});
  Speech.speak(clean, {
    rate: 1.0,
    pitch: 1.0,
  });
}

export function stopSpeaking(): void {
  Speech.stop().catch(() => {});
}
