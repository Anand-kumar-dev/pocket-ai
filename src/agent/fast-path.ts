import type { MemoryCategory, TaskPriority } from '@/types/pocket';

export type FastPathMatch =
  | { matched: false }
  | {
      matched: true;
      intent: 'create_task' | 'list_tasks' | 'save_memory' | 'search_memories' | 'create_note' | 'search_notes';
      args: Record<string, unknown>;
    };

/**
 * Parses lightweight relative/clock dates like "tomorrow at 10", "today at 6pm",
 * or "in 30 minutes" into an ISO string. Returns null if no clear time is found.
 */
export function parseSimpleDueDate(text: string, now: Date = new Date()): string | null {
  const lower = text.toLowerCase();

  const relMatch = lower.match(/\bin\s+(\d+)\s+(minute|minutes|min|mins|hour|hours|hr|hrs|day|days)\b/);
  if (relMatch) {
    const amount = Number(relMatch[1]);
    const unit = relMatch[2];
    const target = new Date(now.getTime());
    if (unit.startsWith('min')) target.setMinutes(target.getMinutes() + amount);
    else if (unit.startsWith('h')) target.setHours(target.getHours() + amount);
    else if (unit.startsWith('d')) target.setDate(target.getDate() + amount);
    return target.toISOString();
  }

  let dayOffset: number | null = null;
  if (/\btomorrow\b/.test(lower)) dayOffset = 1;
  else if (/\btoday\b|\btonight\b/.test(lower)) dayOffset = 0;

  const timeMatch = lower.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (dayOffset === null && !timeMatch) {
    return null;
  }

  const target = new Date(now.getTime());
  if (dayOffset !== null) {
    target.setDate(target.getDate() + dayOffset);
  }

  if (timeMatch) {
    let hour = Number(timeMatch[1]);
    const minute = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const meridiem = timeMatch[3];
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    target.setHours(hour, minute, 0, 0);
    if (dayOffset === null && target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
  } else if (/\btonight\b/.test(lower)) {
    target.setHours(20, 0, 0, 0);
  } else {
    target.setHours(9, 0, 0, 0);
  }

  return target.toISOString();
}

function stripDuePhrase(raw: string): string {
  return raw
    .replace(/\b(tomorrow|today|tonight)\b/gi, '')
    .replace(/\bin\s+\d+\s+(minute|minutes|min|mins|hour|hours|hr|hrs|day|days)\b/gi, '')
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,:-]+|[\s,:-]+$/g, '')
    .trim();
}

function inferMemoryCategory(text: string): MemoryCategory {
  const lower = text.toLowerCase();
  if (/\b(prefer|like|dislike|favorite|always|never)\b/.test(lower)) return 'preference';
  if (/\b(project|app|repo|sprint|deadline|build)\b/.test(lower)) return 'project';
  if (/\b(mom|dad|friend|colleague|brother|sister|wife|husband)\b/.test(lower)) return 'person';
  return 'fact';
}

function inferPriority(text: string): TaskPriority {
  const lower = text.toLowerCase();
  if (/\b(urgent|asap|critical|high priority|important)\b/.test(lower)) return 'high';
  if (/\b(later|low priority|someday)\b/.test(lower)) return 'low';
  return 'normal';
}

/**
 * Deterministic <5ms command parser for straightforward personal agent intents.
 * Returns { matched: false } for conversational or multi-step reasoning prompts.
 */
export function parseFastPath(input: string, now: Date = new Date()): FastPathMatch {
  const trimmed = input.trim();
  if (!trimmed) return { matched: false };

  // 1. Reminders / tasks
  const remindMatch = trimmed.match(
    /^(?:remind me(?:\s+to)?|add (?:a )?(?:task|reminder)(?:\s+to)?|todo:?)\s+(.+)$/i,
  );
  if (remindMatch) {
    const body = remindMatch[1].trim();
    const dueAt = parseSimpleDueDate(body, now);
    const title = stripDuePhrase(body) || body;
    return {
      matched: true,
      intent: 'create_task',
      args: {
        title,
        dueAt,
        priority: inferPriority(body),
      },
    };
  }

  // 2. List tasks
  if (
    /^(?:show|list|what are|view|check)\s+(?:my\s+)?(?:open\s+)?(?:tasks|reminders|todos)\??$/i.test(
      trimmed,
    )
  ) {
    return {
      matched: true,
      intent: 'list_tasks',
      args: { filter: 'open' },
    };
  }

  // 3. Save memory
  const rememberMatch = trimmed.match(
    /^(?:remember(?:\s+that)?|save memory:?|keep in mind(?:\s+that)?)\s+(.+)$/i,
  );
  if (rememberMatch) {
    const content = rememberMatch[1].trim();
    return {
      matched: true,
      intent: 'save_memory',
      args: {
        content,
        category: inferMemoryCategory(content),
        importance: 4,
      },
    };
  }

  // 4. Create note
  const noteMatch = trimmed.match(
    /^(?:note:?|take a note(?:\s+about)?|save note:?)\s+(.+)$/i,
  );
  if (noteMatch) {
    const rawBody = noteMatch[1].trim();
    const colonSplit = rawBody.split(/:\s+/, 2);
    const title =
      colonSplit.length === 2 ? colonSplit[0].trim() : rawBody.split(/\s+/).slice(0, 5).join(' ');
    const body = colonSplit.length === 2 ? colonSplit[1].trim() : rawBody;
    return {
      matched: true,
      intent: 'create_note',
      args: { title, body, tags: [] },
    };
  }

  // 5. Search notes
  const searchNotesMatch = trimmed.match(
    /^(?:search|find|lookup)\s+(?:my\s+)?notes?\s+(?:for|about)\s+(.+)$/i,
  );
  if (searchNotesMatch) {
    return {
      matched: true,
      intent: 'search_notes',
      args: { query: searchNotesMatch[1].trim() },
    };
  }

  // 6. Search memories
  const searchMemMatch = trimmed.match(
    /^(?:search|find|recall|what did i remember)\s+(?:memories?|about)\s+(.+)$/i,
  );
  if (searchMemMatch) {
    return {
      matched: true,
      intent: 'search_memories',
      args: { query: searchMemMatch[1].trim() },
    };
  }

  return { matched: false };
}
