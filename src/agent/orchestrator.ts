import {
  ConversationsRepo,
  MemoriesRepo,
  ModelsRepo,
  NotesRepo,
  TasksRepo,
} from '@/database/repositories';
import type {
  ChatMessage,
  InstalledModel,
  PendingConfirmation,
  ToolCallRecord,
} from '@/types/pocket';
import { CactusRuntime, type CactusChatMessage } from '@/ai/cactus/client';
import { parseFastPath } from '@/agent/fast-path';
import { getOpenAiToolsJson, runToolSafely, type ToolContext } from '@/tools/registry';

export interface AgentRunCallbacks {
  onStreamToken?: (partialText: string) => void;
}

export interface AgentRunOutcome {
  assistantMessage: ChatMessage;
  pendingConfirmations: PendingConfirmation[];
}

function getActiveModel(installed: InstalledModel[], role: InstalledModel['role']): InstalledModel | undefined {
  return installed.find((m) => m.role === role && m.isActive) ?? installed.find((m) => m.role === role);
}

function formatFastPathReply(intent: string, result: unknown): string {
  const data = (result ?? {}) as Record<string, unknown>;
  switch (intent) {
    case 'create_task': {
      const task = data.task as { title?: string; dueAt?: string | null } | undefined;
      const dueStr = task?.dueAt
        ? ` (scheduled for ${new Date(task.dueAt).toLocaleString()})`
        : '';
      const reminderNote = data.reminderScheduled ? ' Offline notification set.' : '';
      return `Added task: "${task?.title ?? 'Task'}"${dueStr}.${reminderNote}`;
    }
    case 'list_tasks': {
      const tasks = (data.tasks as { title: string; dueAt: string | null }[] | undefined) ?? [];
      if (tasks.length === 0) return 'You have no open tasks right now.';
      const lines = tasks.map(
        (t, idx) =>
          `${idx + 1}. ${t.title}${t.dueAt ? ` — ${new Date(t.dueAt).toLocaleString()}` : ''}`,
      );
      return `Open tasks (${tasks.length}):\n${lines.join('\n')}`;
    }
    case 'save_memory': {
      const mem = data.memory as { content?: string; category?: string } | undefined;
      return `Saved to local memory [${mem?.category ?? 'fact'}]: "${mem?.content ?? ''}".`;
    }
    case 'create_note': {
      const note = data.note as { title?: string } | undefined;
      return `Saved note "${note?.title ?? 'Note'}" to your offline vault.`;
    }
    case 'search_notes': {
      const notes = (data.notes as { title: string; body: string }[] | undefined) ?? [];
      if (notes.length === 0) return 'No matching notes found in your offline vault.';
      return `Found ${notes.length} note(s):\n${notes
        .map((n) => `• ${n.title}: ${n.body.slice(0, 120)}`)
        .join('\n')}`;
    }
    case 'search_memories': {
      const mems = (data.memories as { content: string; category: string }[] | undefined) ?? [];
      if (mems.length === 0) return 'No matching memories found locally.';
      return `Recalled ${mems.length} memory item(s):\n${mems
        .map((m) => `• [${m.category}] ${m.content}`)
        .join('\n')}`;
    }
    default:
      return 'Done.';
  }
}

export async function runOfflineAgentTurn(params: {
  conversationId: string;
  userText: string;
  imageUri?: string;
  callbacks?: AgentRunCallbacks;
}): Promise<AgentRunOutcome> {
  const startMs = Date.now();
  const installed = await ModelsRepo.list();
  const embedModel = getActiveModel(installed, 'embedding');

  const toolContext: ToolContext = {
    embedText:
      embedModel && CactusRuntime.isAvailable()
        ? (text: string) =>
            CactusRuntime.embed({
              modelId: embedModel.id,
              modelPath: embedModel.localPath,
              text,
            })
        : undefined,
  };

  // Persist user message first
  await ConversationsRepo.addMessage({
    conversationId: params.conversationId,
    role: 'user',
    content: params.userText,
    route: 'system',
    imageUri: params.imageUri,
  });

  // 1. Fast-Path Deterministic Execution (only when no image is attached)
  if (!params.imageUri) {
    const fast = parseFastPath(params.userText);
    if (fast.matched) {
      const { record } = await runToolSafely(fast.intent, fast.args, toolContext);
      const reply =
        record.status === 'executed'
          ? formatFastPathReply(fast.intent, record.result)
          : `Fast-path error: ${record.error ?? 'failed'}`;

      const assistantMessage = await ConversationsRepo.addMessage({
        conversationId: params.conversationId,
        role: 'assistant',
        content: reply,
        route: 'fast_path',
        latencyMs: Date.now() - startMs,
        toolCalls: [record],
      });
      return { assistantMessage, pendingConfirmations: [] };
    }
  }

  // 2. Check whether Cactus native runtime + local model are available
  const visionModel = getActiveModel(installed, 'vision');
  const chatModel = getActiveModel(installed, 'chat');
  const chosenRole: 'vision' | 'chat' = params.imageUri && visionModel ? 'vision' : 'chat';
  const activeModel = chosenRole === 'vision' ? visionModel : chatModel;

  if (!CactusRuntime.isAvailable() || !activeModel) {
    // Graceful offline helpful fallback: still search local memories & notes with FTS5!
    const [memories, notes, tasks] = await Promise.all([
      MemoriesRepo.search(params.userText, null, 3),
      NotesRepo.search(params.userText, 3),
      TasksRepo.list('open'),
    ]);

    const hints: string[] = [];
    if (!CactusRuntime.isAvailable()) {
      hints.push(
        'Cactus native engine is not linked in this runtime (Expo Go / Web). Build a custom dev client (`eas build --profile development` or `npx expo run:android`) to run local neural inference.',
      );
    } else {
      hints.push(
        'No offline chat model is downloaded yet. Open the Models tab to download LFM2.5 350M or Qwen 3.5 0.8B once over Wi-Fi.',
      );
    }

    if (memories.length > 0) {
      hints.push(
        `Local memories matching your query:\n${memories.map((m) => `• ${m.content}`).join('\n')}`,
      );
    }
    if (notes.length > 0) {
      hints.push(
        `Matching vault notes:\n${notes.map((n) => `• ${n.title}: ${n.body.slice(0, 100)}`).join('\n')}`,
      );
    }
    if (memories.length === 0 && notes.length === 0) {
      hints.push(
        `Tip: Deterministic Fast-Path works right now even without an LLM — try "Remind me to call Rahul tomorrow at 10", "Remember I prefer concise replies", "Note: Kickoff summary", or "Show my tasks" (${tasks.length} open).`,
      );
    }

    const assistantMessage = await ConversationsRepo.addMessage({
      conversationId: params.conversationId,
      role: 'assistant',
      content: hints.join('\n\n'),
      route: 'fast_path',
      latencyMs: Date.now() - startMs,
    });
    return { assistantMessage, pendingConfirmations: [] };
  }

  // 3. Retrieve grounded local context (SQLite FTS5 + optional Cactus vector similarity)
  const queryEmbedding = toolContext.embedText
    ? await toolContext.embedText(params.userText)
    : null;
  const [relevantMemories, relevantNotes, openTasks, recentHistory] = await Promise.all([
    MemoriesRepo.search(params.userText, queryEmbedding, 5),
    NotesRepo.search(params.userText, 3),
    TasksRepo.list('open'),
    ConversationsRepo.getMessages(params.conversationId),
  ]);

  const contextLines: string[] = [
    `Current local datetime: ${new Date().toISOString()}`,
    'You are Pocket AI, a 100% offline personal assistant running privately on-device.',
    'Use tools whenever the user asks to create/list/complete tasks, save/search memories, or create/search notes. Never invent stored facts.',
  ];
  if (relevantMemories.length > 0) {
    contextLines.push(
      'Relevant user memories:\n' +
        relevantMemories.map((m) => `- [${m.category}] ${m.content}`).join('\n'),
    );
  }
  if (relevantNotes.length > 0) {
    contextLines.push(
      'Relevant local notes:\n' +
        relevantNotes.map((n) => `- ${n.title}: ${n.body.slice(0, 200)}`).join('\n'),
    );
  }
  if (openTasks.length > 0) {
    contextLines.push(
      'Open tasks:\n' +
        openTasks
          .slice(0, 6)
          .map((t) => `- [${t.id}] ${t.title}${t.dueAt ? ` (due ${t.dueAt})` : ''}`)
          .join('\n'),
    );
  }

  const messages: CactusChatMessage[] = [
    { role: 'system', content: contextLines.join('\n\n') },
    ...recentHistory.slice(-8, -1).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    {
      role: 'user',
      content: params.userText,
      images: params.imageUri ? [params.imageUri] : undefined,
    },
  ];

  const toolsJson = chosenRole === 'chat' ? getOpenAiToolsJson() : null;
  const allToolCalls: ToolCallRecord[] = [];
  const pendingConfirmations: PendingConfirmation[] = [];

  let streamedText = '';
  let finalReply = '';
  let decodeTps: number | undefined;

  // Up to 3 tool-execution rounds
  for (let step = 0; step < 3; step += 1) {
    streamedText = '';
    const completion = await CactusRuntime.complete({
      role: chosenRole,
      modelId: activeModel.id,
      modelPath: activeModel.localPath,
      messages,
      toolsJson,
      onToken: (tok) => {
        streamedText += tok;
        params.callbacks?.onStreamToken?.(streamedText);
      },
    });

    decodeTps = completion.decodeTps ?? decodeTps;

    if (completion.functionCalls.length === 0) {
      finalReply = completion.response || streamedText;
      break;
    }

    const toolOutputs: unknown[] = [];
    for (const fc of completion.functionCalls) {
      const { record, pendingSummary } = await runToolSafely(fc.name, fc.arguments, toolContext);
      allToolCalls.push(record);
      if (record.status === 'pending_approval') {
        pendingConfirmations.push({
          id: record.id,
          toolName: record.name,
          summary: pendingSummary ?? `Allow ${record.name}?`,
          arguments: record.arguments,
          conversationId: params.conversationId,
        });
        toolOutputs.push({ name: record.name, status: 'awaiting_user_confirmation' });
      } else {
        toolOutputs.push({
          name: record.name,
          status: record.status,
          result: record.result,
          error: record.error,
        });
      }
    }

    messages.push({
      role: 'assistant',
      content: completion.response || JSON.stringify(completion.functionCalls),
    });
    messages.push({
      role: 'tool',
      content: JSON.stringify(toolOutputs),
    });

    if (pendingConfirmations.length > 0) {
      finalReply =
        completion.response ||
        'I prepared a protected action that needs your confirmation below before executing.';
      break;
    }
  }

  if (!finalReply) {
    finalReply = 'Completed local tool actions.';
  }

  const assistantMessage = await ConversationsRepo.addMessage({
    conversationId: params.conversationId,
    role: 'assistant',
    content: finalReply,
    route: 'cactus_llm',
    latencyMs: Date.now() - startMs,
    tokensPerSec: decodeTps,
    toolCalls: allToolCalls.length > 0 ? allToolCalls : undefined,
  });

  return { assistantMessage, pendingConfirmations };
}
