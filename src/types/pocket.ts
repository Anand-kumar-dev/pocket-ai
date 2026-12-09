export type ModelRole = 'chat' | 'vision' | 'speech' | 'embedding';

export type ModelQuant = 'int4' | 'int8' | 'cact';

export type DeviceProfile = 'light' | 'balanced' | 'performance';

export interface ModelCatalogItem {
  id: string;
  name: string;
  family: string;
  role: ModelRole;
  description: string;
  repoId: string;
  downloadUrl: string;
  fileName: string;
  archiveFormat: 'zip' | 'cact' | 'dir';
  sizeMb: number;
  minRamGb: number;
  supportsTools: boolean;
  supportsVision: boolean;
  supportsAudio: boolean;
  supportsStreaming: boolean;
  recommendedProfile: DeviceProfile;
}

export interface InstalledModel {
  id: string;
  name: string;
  role: ModelRole;
  localPath: string;
  sizeBytes: number;
  downloadedAt: string;
  isActive: boolean;
}

export type ExecutionRoute = 'fast_path' | 'cactus_llm' | 'system';

export interface ToolCallRecord {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  status: 'executed' | 'pending_approval' | 'denied' | 'failed';
  result?: unknown;
  error?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  route: ExecutionRoute;
  latencyMs?: number;
  tokensPerSec?: number;
  imageUri?: string;
  toolCalls?: ToolCallRecord[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type MemoryCategory = 'fact' | 'preference' | 'person' | 'project' | 'context';

export interface MemoryItem {
  id: string;
  content: string;
  category: MemoryCategory;
  importance: number;
  embedding?: number[] | null;
  createdAt: string;
  updatedAt: string;
  score?: number;
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'low' | 'normal' | 'high';

export interface TaskItem {
  id: string;
  title: string;
  dueAt: string | null;
  priority: TaskPriority;
  completed: boolean;
  notificationId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PendingConfirmation {
  id: string;
  toolName: string;
  summary: string;
  arguments: Record<string, unknown>;
  conversationId: string;
}
