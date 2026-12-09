import { create } from 'zustand';
import * as Device from 'expo-device';

import {
  ConversationsRepo,
  MemoriesRepo,
  ModelsRepo,
  NotesRepo,
  TasksRepo,
} from '@/database/repositories';
import { CactusRuntime } from '@/ai/cactus/client';
import { recommendProfile } from '@/ai/models/catalog';
import { downloadCatalogModel, deleteLocalModel } from '@/ai/models/downloader';
import { runOfflineAgentTurn } from '@/agent/orchestrator';
import { runToolSafely } from '@/tools/registry';
import type {
  ChatMessage,
  DeviceProfile,
  InstalledModel,
  MemoryCategory,
  MemoryItem,
  ModelCatalogItem,
  NoteItem,
  PendingConfirmation,
  TaskItem,
} from '@/types/pocket';

interface PocketState {
  initialized: boolean;
  initializing: boolean;
  nativeLinked: boolean;
  deviceProfile: DeviceProfile;
  conversationId: string | null;
  messages: ChatMessage[];
  streamingText: string;
  isGenerating: boolean;
  pendingConfirmations: PendingConfirmation[];
  memories: MemoryItem[];
  notes: NoteItem[];
  tasks: TaskItem[];
  installedModels: InstalledModel[];
  downloadProgress: Record<string, number>;
  errorBanner: string | null;

  bootstrap: () => Promise<void>;
  refreshVault: () => Promise<void>;
  sendMessage: (text: string, imageUri?: string) => Promise<void>;
  clearConversation: () => Promise<void>;
  resolveConfirmation: (confirmationId: string, approved: boolean) => Promise<void>;

  addMemory: (content: string, category?: MemoryCategory) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  addNote: (title: string, body: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  addTask: (title: string, dueAt?: string | null) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  downloadModel: (item: ModelCatalogItem) => Promise<void>;
  activateModel: (model: InstalledModel) => Promise<void>;
  removeModel: (model: InstalledModel) => Promise<void>;
  dismissError: () => void;
}

export const usePocketStore = create<PocketState>((set, get) => ({
  initialized: false,
  initializing: false,
  nativeLinked: CactusRuntime.isAvailable(),
  deviceProfile: recommendProfile(Device.totalMemory),
  conversationId: null,
  messages: [],
  streamingText: '',
  isGenerating: false,
  pendingConfirmations: [],
  memories: [],
  notes: [],
  tasks: [],
  installedModels: [],
  downloadProgress: {},
  errorBanner: null,

  async bootstrap() {
    if (get().initialized || get().initializing) return;
    set({ initializing: true, errorBanner: null });
    try {
      const conv = await ConversationsRepo.ensureDefault();
      const [messages, memories, notes, tasks, installedModels] = await Promise.all([
        ConversationsRepo.getMessages(conv.id),
        MemoriesRepo.list(),
        NotesRepo.list(),
        TasksRepo.list('all'),
        ModelsRepo.list(),
      ]);

      set({
        initialized: true,
        initializing: false,
        nativeLinked: CactusRuntime.isAvailable(),
        deviceProfile: recommendProfile(Device.totalMemory),
        conversationId: conv.id,
        messages,
        memories,
        notes,
        tasks,
        installedModels,
      });
    } catch (err) {
      set({
        initializing: false,
        errorBanner: err instanceof Error ? err.message : 'Failed to initialize offline database.',
      });
    }
  },

  async refreshVault() {
    const [memories, notes, tasks, installedModels] = await Promise.all([
      MemoriesRepo.list(),
      NotesRepo.list(),
      TasksRepo.list('all'),
      ModelsRepo.list(),
    ]);
    set({ memories, notes, tasks, installedModels });
  },

  async sendMessage(text: string, imageUri?: string) {
    const trimmed = text.trim();
    if ((!trimmed && !imageUri) || get().isGenerating) return;
    if (!get().conversationId) await get().bootstrap();
    const conversationId = get().conversationId;
    if (!conversationId) return;

    set({ isGenerating: true, streamingText: '', errorBanner: null });
    try {
      // Optimistically render user message while fast-path or LLM runs
      const provisionalUser: ChatMessage = {
        id: `temp_${Date.now()}`,
        conversationId,
        role: 'user',
        content: trimmed || 'Inspect attached image',
        route: 'system',
        imageUri,
        createdAt: new Date().toISOString(),
      };
      set((state) => ({ messages: [...state.messages, provisionalUser] }));

      const outcome = await runOfflineAgentTurn({
        conversationId,
        userText: trimmed || 'Describe this image and extract key details.',
        imageUri,
        callbacks: {
          onStreamToken: (partial) => set({ streamingText: partial }),
        },
      });

      const updatedMessages = await ConversationsRepo.getMessages(conversationId);
      set((state) => ({
        messages: updatedMessages,
        streamingText: '',
        isGenerating: false,
        pendingConfirmations: [
          ...state.pendingConfirmations,
          ...outcome.pendingConfirmations,
        ],
      }));
      await get().refreshVault();
    } catch (err) {
      set({
        isGenerating: false,
        streamingText: '',
        errorBanner: err instanceof Error ? err.message : 'Agent turn failed.',
      });
    }
  },

  async clearConversation() {
    const conversationId = get().conversationId;
    if (!conversationId) return;
    await ConversationsRepo.clearMessages(conversationId);
    set({ messages: [], pendingConfirmations: [] });
  },

  async resolveConfirmation(confirmationId: string, approved: boolean) {
    const target = get().pendingConfirmations.find((c) => c.id === confirmationId);
    if (!target) return;

    set((state) => ({
      pendingConfirmations: state.pendingConfirmations.filter((c) => c.id !== confirmationId),
    }));

    if (!approved) {
      await ConversationsRepo.addMessage({
        conversationId: target.conversationId,
        role: 'assistant',
        content: `Cancelled "${target.toolName}".`,
        route: 'system',
      });
    } else {
      const { record } = await runToolSafely(target.toolName, target.arguments, {}, true);
      await ConversationsRepo.addMessage({
        conversationId: target.conversationId,
        role: 'assistant',
        content:
          record.status === 'executed'
            ? `Confirmed and executed ${target.toolName}.`
            : `Failed ${target.toolName}: ${record.error ?? 'error'}`,
        route: 'system',
        toolCalls: [record],
      });
    }

    const updatedMessages = await ConversationsRepo.getMessages(target.conversationId);
    set({ messages: updatedMessages });
    await get().refreshVault();
  },

  async addMemory(content: string, category: MemoryCategory = 'fact') {
    if (!content.trim()) return;
    await MemoriesRepo.save({ content, category, importance: 4 });
    await get().refreshVault();
  },

  async deleteMemory(id: string) {
    await MemoriesRepo.remove(id);
    await get().refreshVault();
  },

  async addNote(title: string, body: string) {
    if (!title.trim() || !body.trim()) return;
    await NotesRepo.create({ title, body });
    await get().refreshVault();
  },

  async deleteNote(id: string) {
    await NotesRepo.remove(id);
    await get().refreshVault();
  },

  async addTask(title: string, dueAt?: string | null) {
    if (!title.trim()) return;
    await TasksRepo.create({ title, dueAt: dueAt ?? null });
    await get().refreshVault();
  },

  async toggleTask(id: string) {
    await TasksRepo.toggle(id);
    await get().refreshVault();
  },

  async deleteTask(id: string) {
    await TasksRepo.remove(id);
    await get().refreshVault();
  },

  async downloadModel(item: ModelCatalogItem) {
    set((state) => ({
      downloadProgress: { ...state.downloadProgress, [item.id]: 0.01 },
      errorBanner: null,
    }));
    try {
      const installed = await downloadCatalogModel(item, (fraction) => {
        set((state) => ({
          downloadProgress: { ...state.downloadProgress, [item.id]: fraction },
        }));
      });
      await ModelsRepo.upsert(installed);
      set((state) => {
        const next = { ...state.downloadProgress };
        delete next[item.id];
        return { downloadProgress: next };
      });
      await get().refreshVault();
    } catch (err) {
      set((state) => {
        const next = { ...state.downloadProgress };
        delete next[item.id];
        return {
          downloadProgress: next,
          errorBanner: err instanceof Error ? err.message : `Failed to download ${item.name}`,
        };
      });
    }
  },

  async activateModel(model: InstalledModel) {
    await ModelsRepo.setActive(model.id, model.role);
    await get().refreshVault();
  },

  async removeModel(model: InstalledModel) {
    if (CactusRuntime.getLoadedModelId(model.role) === model.id) {
      await CactusRuntime.unload(model.role);
    }
    await deleteLocalModel(model.localPath);
    await ModelsRepo.remove(model.id);
    await get().refreshVault();
  },

  dismissError() {
    set({ errorBanner: null });
  },
}));
