import type {
  ChatMessage,
  Conversation,
  InstalledModel,
  MemoryCategory,
  MemoryItem,
  ModelRole,
  NoteItem,
  TaskItem,
  TaskPriority,
  ToolCallRecord,
} from '@/types/pocket';
import {
  cosineSimilarity,
  decodeEmbeddingBlob,
  encodeEmbeddingBlob,
  makeId,
  sanitizeFtsQuery,
} from '@/utils/vector';

import { getDatabase, isFtsAvailable } from './client';

export const ConversationsRepo = {
  async ensureDefault(): Promise<Conversation> {
    const db = await getDatabase();
    const existing = await db.getFirstAsync<{
      id: string;
      title: string;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM conversations ORDER BY updated_at DESC LIMIT 1;');

    if (existing) {
      return {
        id: existing.id,
        title: existing.title,
        createdAt: existing.created_at,
        updatedAt: existing.updated_at,
      };
    }

    return this.create('Pocket Session');
  },

  async create(title: string): Promise<Conversation> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const id = makeId('conv');
    await db.runAsync(
      'INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?);',
      id,
      title,
      now,
      now,
    );
    return { id, title, createdAt: now, updatedAt: now };
  },

  async list(): Promise<Conversation[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      title: string;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM conversations ORDER BY updated_at DESC;');
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  },

  async getMessages(conversationId: string): Promise<ChatMessage[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      conversation_id: string;
      role: 'user' | 'assistant' | 'system';
      content: string;
      route: ChatMessage['route'];
      latency_ms: number | null;
      tokens_per_sec: number | null;
      image_uri: string | null;
      tool_calls_json: string | null;
      created_at: string;
    }>('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC;', conversationId);

    return rows.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      role: r.role,
      content: r.content,
      route: r.route,
      latencyMs: r.latency_ms ?? undefined,
      tokensPerSec: r.tokens_per_sec ?? undefined,
      imageUri: r.image_uri ?? undefined,
      toolCalls: r.tool_calls_json ? (JSON.parse(r.tool_calls_json) as ToolCallRecord[]) : undefined,
      createdAt: r.created_at,
    }));
  },

  async addMessage(input: Omit<ChatMessage, 'id' | 'createdAt'>): Promise<ChatMessage> {
    const db = await getDatabase();
    const id = makeId('msg');
    const createdAt = new Date().toISOString();

    await db.runAsync(
      `INSERT INTO messages (
        id, conversation_id, role, content, route, latency_ms, tokens_per_sec, image_uri, tool_calls_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      id,
      input.conversationId,
      input.role,
      input.content,
      input.route,
      input.latencyMs ?? null,
      input.tokensPerSec ?? null,
      input.imageUri ?? null,
      input.toolCalls ? JSON.stringify(input.toolCalls) : null,
      createdAt,
    );

    await db.runAsync(
      'UPDATE conversations SET updated_at = ? WHERE id = ?;',
      createdAt,
      input.conversationId,
    );

    return {
      ...input,
      id,
      createdAt,
    };
  },

  async clearMessages(conversationId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM messages WHERE conversation_id = ?;', conversationId);
  },
};

export const MemoriesRepo = {
  async save(input: {
    content: string;
    category?: MemoryCategory;
    importance?: number;
    embedding?: number[] | null;
  }): Promise<MemoryItem> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const id = makeId('mem');
    const category = input.category ?? 'fact';
    const importance = Math.min(5, Math.max(1, input.importance ?? 3));
    const blob = input.embedding ? encodeEmbeddingBlob(input.embedding) : null;

    await db.runAsync(
      `INSERT INTO memories (id, content, category, importance, embedding_blob, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      id,
      input.content.trim(),
      category,
      importance,
      blob,
      now,
      now,
    );

    if (isFtsAvailable()) {
      await db.runAsync(
        'INSERT INTO memories_fts (id, content, category) VALUES (?, ?, ?);',
        id,
        input.content.trim(),
        category,
      );
    }

    return {
      id,
      content: input.content.trim(),
      category,
      importance,
      embedding: input.embedding ?? null,
      createdAt: now,
      updatedAt: now,
    };
  },

  async list(limit = 100): Promise<MemoryItem[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      content: string;
      category: MemoryCategory;
      importance: number;
      embedding_blob: Uint8Array | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM memories ORDER BY importance DESC, updated_at DESC LIMIT ?;', limit);

    return rows.map((r) => ({
      id: r.id,
      content: r.content,
      category: r.category,
      importance: r.importance,
      embedding: decodeEmbeddingBlob(r.embedding_blob),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  },

  async search(query: string, queryEmbedding?: number[] | null, limit = 5): Promise<MemoryItem[]> {
    const db = await getDatabase();
    const ftsQuery = sanitizeFtsQuery(query);
    const lexicalScores = new Map<string, number>();

    if (ftsQuery && isFtsAvailable()) {
      try {
        const ftsRows = await db.getAllAsync<{ id: string; rank: number }>(
          'SELECT id, bm25(memories_fts) AS rank FROM memories_fts WHERE memories_fts MATCH ? ORDER BY rank LIMIT ?;',
          ftsQuery,
          limit * 3,
        );
        ftsRows.forEach((row, index) => {
          lexicalScores.set(row.id, Math.max(0.2, 1 - index * 0.12));
        });
      } catch {
        // Fallback handled below
      }
    } else if (query.trim().length > 0) {
      const likeTerm = `%${query.trim()}%`;
      const likeRows = await db.getAllAsync<{ id: string }>(
        'SELECT id FROM memories WHERE content LIKE ? LIMIT ?;',
        likeTerm,
        limit * 3,
      );
      likeRows.forEach((row, index) => {
        lexicalScores.set(row.id, Math.max(0.2, 1 - index * 0.12));
      });
    }

    const allMemories = await this.list(200);
    const scored = allMemories
      .map((item) => {
        const lexical = lexicalScores.get(item.id) ?? 0;
        const semantic =
          queryEmbedding && item.embedding
            ? Math.max(0, cosineSimilarity(queryEmbedding, item.embedding))
            : 0;
        const importanceBoost = (item.importance - 1) * 0.04;
        const score = semantic > 0 ? semantic * 0.65 + lexical * 0.35 + importanceBoost : lexical + importanceBoost;
        return { ...item, score };
      })
      .filter((item) => {
        if (!query.trim()) return true;
        return (lexicalScores.get(item.id) ?? 0) > 0 || (queryEmbedding != null && (item.score ?? 0) > 0.28);
      })
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    return scored.slice(0, limit);
  },

  async remove(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM memories WHERE id = ?;', id);
    if (isFtsAvailable()) {
      await db.runAsync('DELETE FROM memories_fts WHERE id = ?;', id);
    }
  },
};

export const NotesRepo = {
  async create(input: { title: string; body: string; tags?: string[] }): Promise<NoteItem> {
    const db = await getDatabase();
    const id = makeId('note');
    const now = new Date().toISOString();
    const tags = input.tags ?? [];

    await db.runAsync(
      'INSERT INTO notes (id, title, body, tags_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?);',
      id,
      input.title.trim(),
      input.body.trim(),
      JSON.stringify(tags),
      now,
      now,
    );

    if (isFtsAvailable()) {
      await db.runAsync(
        'INSERT INTO notes_fts (id, title, body) VALUES (?, ?, ?);',
        id,
        input.title.trim(),
        input.body.trim(),
      );
    }

    return {
      id,
      title: input.title.trim(),
      body: input.body.trim(),
      tags,
      createdAt: now,
      updatedAt: now,
    };
  },

  async list(limit = 100): Promise<NoteItem[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      title: string;
      body: string;
      tags_json: string;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM notes ORDER BY updated_at DESC LIMIT ?;', limit);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      tags: JSON.parse(r.tags_json) as string[],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  },

  async search(query: string, limit = 10): Promise<NoteItem[]> {
    const db = await getDatabase();
    const ftsQuery = sanitizeFtsQuery(query);
    if (!query.trim()) return this.list(limit);

    if (ftsQuery && isFtsAvailable()) {
      try {
        const rows = await db.getAllAsync<{
          id: string;
          title: string;
          body: string;
          tags_json: string;
          created_at: string;
          updated_at: string;
        }>(
          `SELECT n.* FROM notes n
           JOIN notes_fts f ON n.id = f.id
           WHERE notes_fts MATCH ?
           ORDER BY bm25(notes_fts)
           LIMIT ?;`,
          ftsQuery,
          limit,
        );
        return rows.map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          tags: JSON.parse(r.tags_json) as string[],
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      } catch {
        // Fallback to LIKE
      }
    }

    const like = `%${query.trim()}%`;
    const rows = await db.getAllAsync<{
      id: string;
      title: string;
      body: string;
      tags_json: string;
      created_at: string;
      updated_at: string;
    }>(
      'SELECT * FROM notes WHERE title LIKE ? OR body LIKE ? ORDER BY updated_at DESC LIMIT ?;',
      like,
      like,
      limit,
    );
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      tags: JSON.parse(r.tags_json) as string[],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  },

  async remove(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM notes WHERE id = ?;', id);
    if (isFtsAvailable()) {
      await db.runAsync('DELETE FROM notes_fts WHERE id = ?;', id);
    }
  },
};

export const TasksRepo = {
  async create(input: {
    title: string;
    dueAt?: string | null;
    priority?: TaskPriority;
    notificationId?: string | null;
  }): Promise<TaskItem> {
    const db = await getDatabase();
    const id = makeId('task');
    const now = new Date().toISOString();
    const priority = input.priority ?? 'normal';

    await db.runAsync(
      `INSERT INTO tasks (id, title, due_at, priority, completed, notification_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?);`,
      id,
      input.title.trim(),
      input.dueAt ?? null,
      priority,
      input.notificationId ?? null,
      now,
      now,
    );

    return {
      id,
      title: input.title.trim(),
      dueAt: input.dueAt ?? null,
      priority,
      completed: false,
      notificationId: input.notificationId ?? null,
      createdAt: now,
      updatedAt: now,
    };
  },

  async list(filter: 'open' | 'done' | 'all' = 'all'): Promise<TaskItem[]> {
    const db = await getDatabase();
    const where =
      filter === 'open' ? 'WHERE completed = 0' : filter === 'done' ? 'WHERE completed = 1' : '';
    const rows = await db.getAllAsync<{
      id: string;
      title: string;
      due_at: string | null;
      priority: TaskPriority;
      completed: number;
      notification_id: string | null;
      created_at: string;
      updated_at: string;
    }>(`SELECT * FROM tasks ${where} ORDER BY completed ASC, COALESCE(due_at, '9999') ASC, created_at DESC;`);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      dueAt: r.due_at,
      priority: r.priority,
      completed: r.completed === 1,
      notificationId: r.notification_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  },

  async toggle(id: string): Promise<TaskItem | null> {
    const db = await getDatabase();
    const existing = await db.getFirstAsync<{ completed: number }>(
      'SELECT completed FROM tasks WHERE id = ?;',
      id,
    );
    if (!existing) return null;
    const next = existing.completed === 1 ? 0 : 1;
    const now = new Date().toISOString();
    await db.runAsync('UPDATE tasks SET completed = ?, updated_at = ? WHERE id = ?;', next, now, id);
    const updated = await this.list('all');
    return updated.find((t) => t.id === id) ?? null;
  },

  async remove(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM tasks WHERE id = ?;', id);
  },
};

export const ModelsRepo = {
  async list(): Promise<InstalledModel[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      name: string;
      role: ModelRole;
      local_path: string;
      size_bytes: number;
      downloaded_at: string;
      is_active: number;
    }>('SELECT * FROM installed_models ORDER BY downloaded_at DESC;');

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      localPath: r.local_path,
      sizeBytes: r.size_bytes,
      downloadedAt: r.downloaded_at,
      isActive: r.is_active === 1,
    }));
  },

  async upsert(model: Omit<InstalledModel, 'downloadedAt'>): Promise<InstalledModel> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    if (model.isActive) {
      await db.runAsync('UPDATE installed_models SET is_active = 0 WHERE role = ?;', model.role);
    }
    await db.runAsync(
      `INSERT INTO installed_models (id, name, role, local_path, size_bytes, downloaded_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         local_path = excluded.local_path,
         size_bytes = excluded.size_bytes,
         downloaded_at = excluded.downloaded_at,
         is_active = excluded.is_active;`,
      model.id,
      model.name,
      model.role,
      model.localPath,
      model.sizeBytes,
      now,
      model.isActive ? 1 : 0,
    );
    return { ...model, downloadedAt: now };
  },

  async setActive(id: string, role: ModelRole): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE installed_models SET is_active = 0 WHERE role = ?;', role);
    await db.runAsync('UPDATE installed_models SET is_active = 1 WHERE id = ?;', id);
  },

  async remove(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM installed_models WHERE id = ?;', id);
  },
};
