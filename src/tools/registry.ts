import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { z } from 'zod';

import { MemoriesRepo, NotesRepo, TasksRepo } from '@/database/repositories';
import type { MemoryCategory, TaskPriority, ToolCallRecord } from '@/types/pocket';
import { makeId } from '@/utils/vector';

export type ToolPermission = 'safe' | 'confirm';

export interface ToolContext {
  embedText?: (text: string) => Promise<number[] | null>;
}

export interface AgentTool<TArgs = Record<string, unknown>> {
  name: string;
  description: string;
  permission: ToolPermission;
  schema: z.ZodType<TArgs>;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
  };
  summarizeForConfirmation?: (args: TArgs) => string;
  execute: (args: TArgs, context: ToolContext) => Promise<unknown>;
}

async function scheduleOfflineReminder(title: string, dueAtIso: string | null): Promise<string | null> {
  if (!dueAtIso || Platform.OS === 'web') return null;
  const dueMs = Date.parse(dueAtIso);
  if (Number.isNaN(dueMs) || dueMs <= Date.now() + 5000) return null;

  try {
    const perms = await Notifications.getPermissionsAsync();
    let status = perms.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') return null;

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Pocket AI Reminder',
        body: title,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(dueMs),
      },
    });
    return id;
  } catch (err) {
    console.warn('[Notifications] Local schedule skipped:', err);
    return null;
  }
}

const createTaskTool: AgentTool<{
  title: string;
  dueAt?: string | null;
  priority?: TaskPriority;
}> = {
  name: 'create_task',
  description: 'Create a local offline task or reminder, optionally with an ISO-8601 due date.',
  permission: 'safe',
  schema: z.object({
    title: z.string().min(1),
    dueAt: z.string().nullable().optional(),
    priority: z.enum(['low', 'normal', 'high']).optional(),
  }),
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short task or reminder description' },
      dueAt: { type: 'string', description: 'Optional ISO-8601 datetime string' },
      priority: { type: 'string', enum: ['low', 'normal', 'high'] },
    },
    required: ['title'],
  },
  async execute(args) {
    const notificationId = await scheduleOfflineReminder(args.title, args.dueAt ?? null);
    const task = await TasksRepo.create({
      title: args.title,
      dueAt: args.dueAt ?? null,
      priority: args.priority ?? 'normal',
      notificationId,
    });
    return { task, reminderScheduled: notificationId != null };
  },
};

const listTasksTool: AgentTool<{ filter?: 'open' | 'done' | 'all' }> = {
  name: 'list_tasks',
  description: 'List tasks and reminders stored locally on the device.',
  permission: 'safe',
  schema: z.object({
    filter: z.enum(['open', 'done', 'all']).optional(),
  }),
  parameters: {
    type: 'object',
    properties: {
      filter: { type: 'string', enum: ['open', 'done', 'all'] },
    },
    required: [],
  },
  async execute(args) {
    const tasks = await TasksRepo.list(args.filter ?? 'open');
    return { count: tasks.length, tasks: tasks.slice(0, 15) };
  },
};

const completeTaskTool: AgentTool<{ taskId?: string; titleQuery?: string }> = {
  name: 'complete_task',
  description: 'Mark an existing task as completed by ID or matching title.',
  permission: 'safe',
  schema: z.object({
    taskId: z.string().optional(),
    titleQuery: z.string().optional(),
  }),
  parameters: {
    type: 'object',
    properties: {
      taskId: { type: 'string', description: 'Exact task ID' },
      titleQuery: { type: 'string', description: 'Substring of task title' },
    },
    required: [],
  },
  async execute(args) {
    if (args.taskId) {
      const updated = await TasksRepo.toggle(args.taskId);
      return { updated };
    }
    if (args.titleQuery) {
      const all = await TasksRepo.list('open');
      const hit = all.find((t) =>
        t.title.toLowerCase().includes(args.titleQuery!.toLowerCase()),
      );
      if (hit) {
        const updated = await TasksRepo.toggle(hit.id);
        return { updated };
      }
    }
    return { updated: null, message: 'No matching open task found.' };
  },
};

const saveMemoryTool: AgentTool<{
  content: string;
  category?: MemoryCategory;
  importance?: number;
}> = {
  name: 'save_memory',
  description: 'Save a long-term personal fact, preference, or context item into local memory.',
  permission: 'safe',
  schema: z.object({
    content: z.string().min(1),
    category: z.enum(['fact', 'preference', 'person', 'project', 'context']).optional(),
    importance: z.number().int().min(1).max(5).optional(),
  }),
  parameters: {
    type: 'object',
    properties: {
      content: { type: 'string', description: 'Concise fact or preference to remember' },
      category: {
        type: 'string',
        enum: ['fact', 'preference', 'person', 'project', 'context'],
      },
      importance: { type: 'integer', description: '1 (low) to 5 (critical)' },
    },
    required: ['content'],
  },
  async execute(args, context) {
    const embedding = context.embedText ? await context.embedText(args.content) : null;
    const memory = await MemoriesRepo.save({
      content: args.content,
      category: args.category ?? 'fact',
      importance: args.importance ?? 3,
      embedding,
    });
    return { memory, vectorized: embedding != null };
  },
};

const searchMemoriesTool: AgentTool<{ query: string; limit?: number }> = {
  name: 'search_memories',
  description: 'Search saved personal memories using FTS5 and semantic embeddings.',
  permission: 'safe',
  schema: z.object({
    query: z.string().min(1),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Topic or keywords to look up' },
      limit: { type: 'integer', description: 'Max memories to return' },
    },
    required: ['query'],
  },
  async execute(args, context) {
    const queryEmbedding = context.embedText ? await context.embedText(args.query) : null;
    const results = await MemoriesRepo.search(args.query, queryEmbedding, args.limit ?? 5);
    return { count: results.length, memories: results };
  },
};

const createNoteTool: AgentTool<{ title: string; body: string; tags?: string[] }> = {
  name: 'create_note',
  description: 'Save a structured note into the offline SQLite knowledge vault.',
  permission: 'safe',
  schema: z.object({
    title: z.string().min(1),
    body: z.string().min(1),
    tags: z.array(z.string()).optional(),
  }),
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Note title' },
      body: { type: 'string', description: 'Note content' },
      tags: { type: 'array', items: { type: 'string' } },
    },
    required: ['title', 'body'],
  },
  async execute(args) {
    const note = await NotesRepo.create(args);
    return { note };
  },
};

const searchNotesTool: AgentTool<{ query: string; limit?: number }> = {
  name: 'search_notes',
  description: 'Full-text search across offline notes saved in the device vault.',
  permission: 'safe',
  schema: z.object({
    query: z.string().min(1),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Keywords to search notes' },
      limit: { type: 'integer' },
    },
    required: ['query'],
  },
  async execute(args) {
    const notes = await NotesRepo.search(args.query, args.limit ?? 5);
    return { count: notes.length, notes };
  },
};

const deleteTaskTool: AgentTool<{ taskId: string }> = {
  name: 'delete_task',
  description: 'Permanently delete a task from the local database (requires user confirmation).',
  permission: 'confirm',
  schema: z.object({
    taskId: z.string().min(1),
  }),
  parameters: {
    type: 'object',
    properties: {
      taskId: { type: 'string', description: 'ID of the task to delete' },
    },
    required: ['taskId'],
  },
  summarizeForConfirmation: (args) => `Delete task ${args.taskId}?`,
  async execute(args) {
    await TasksRepo.remove(args.taskId);
    return { deleted: args.taskId };
  },
};

const deleteMemoryTool: AgentTool<{ memoryId: string }> = {
  name: 'delete_memory',
  description: 'Permanently delete a saved memory (requires user confirmation).',
  permission: 'confirm',
  schema: z.object({
    memoryId: z.string().min(1),
  }),
  parameters: {
    type: 'object',
    properties: {
      memoryId: { type: 'string', description: 'ID of the memory to delete' },
    },
    required: ['memoryId'],
  },
  summarizeForConfirmation: (args) => `Forget memory ${args.memoryId}?`,
  async execute(args) {
    await MemoriesRepo.remove(args.memoryId);
    return { deleted: args.memoryId };
  },
};

export const TOOL_REGISTRY: Record<string, AgentTool<any>> = {
  create_task: createTaskTool,
  list_tasks: listTasksTool,
  complete_task: completeTaskTool,
  save_memory: saveMemoryTool,
  search_memories: searchMemoriesTool,
  create_note: createNoteTool,
  search_notes: searchNotesTool,
  delete_task: deleteTaskTool,
  delete_memory: deleteMemoryTool,
};

export function getOpenAiToolsJson(): string {
  const defs = Object.values(TOOL_REGISTRY).map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
  return JSON.stringify(defs);
}

export async function runToolSafely(
  name: string,
  rawArgs: unknown,
  context: ToolContext,
  bypassConfirmation = false,
): Promise<{
  record: ToolCallRecord;
  pendingSummary?: string;
}> {
  const tool = TOOL_REGISTRY[name];
  const id = makeId('call');

  if (!tool) {
    return {
      record: {
        id,
        name,
        arguments: typeof rawArgs === 'object' && rawArgs ? (rawArgs as Record<string, unknown>) : {},
        status: 'failed',
        error: `Unknown tool: ${name}`,
      },
    };
  }

  const parsed = tool.schema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return {
      record: {
        id,
        name,
        arguments: typeof rawArgs === 'object' && rawArgs ? (rawArgs as Record<string, unknown>) : {},
        status: 'failed',
        error: parsed.error.issues.map((i) => i.message).join('; '),
      },
    };
  }

  if (tool.permission === 'confirm' && !bypassConfirmation) {
    return {
      record: {
        id,
        name,
        arguments: parsed.data as Record<string, unknown>,
        status: 'pending_approval',
      },
      pendingSummary:
        tool.summarizeForConfirmation?.(parsed.data) ?? `Allow ${tool.name}?`,
    };
  }

  try {
    const result = await tool.execute(parsed.data, context);
    return {
      record: {
        id,
        name,
        arguments: parsed.data as Record<string, unknown>,
        status: 'executed',
        result,
      },
    };
  } catch (err) {
    return {
      record: {
        id,
        name,
        arguments: parsed.data as Record<string, unknown>,
        status: 'failed',
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
