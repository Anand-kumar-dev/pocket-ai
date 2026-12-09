import assert from 'node:assert/strict';
import test from 'node:test';

import { parseFastPath, parseSimpleDueDate } from '../src/agent/fast-path.ts';
import { cosineSimilarity, sanitizeFtsQuery } from '../src/utils/vector.ts';

test('parseFastPath extracts reminder with tomorrow time', () => {
  const now = new Date('2026-12-09T08:00:00.000Z');
  const res = parseFastPath('Remind me to call Rahul tomorrow at 10', now);
  assert.equal(res.matched, true);
  if (res.matched) {
    assert.equal(res.intent, 'create_task');
    assert.equal(res.args.title, 'call Rahul');
    assert.ok(typeof res.args.dueAt === 'string');
    const due = new Date(res.args.dueAt as string);
    assert.equal(due.getHours(), 10);
  }
});

test('parseSimpleDueDate handles relative minutes', () => {
  const now = new Date('2026-12-09T08:00:00.000Z');
  const iso = parseSimpleDueDate('stretch in 30 minutes', now);
  assert.ok(iso);
  assert.equal(new Date(iso!).getTime(), now.getTime() + 30 * 60 * 1000);
});

test('parseFastPath extracts memory and note commands', () => {
  const mem = parseFastPath('Remember that I prefer concise replies');
  assert.equal(mem.matched, true);
  if (mem.matched) {
    assert.equal(mem.intent, 'save_memory');
    assert.equal(mem.args.category, 'preference');
  }

  const note = parseFastPath('Note: Sprint Plan: Ship offline Cactus v2.2.2');
  assert.equal(note.matched, true);
  if (note.matched) {
    assert.equal(note.intent, 'create_note');
    assert.equal(note.args.title, 'Sprint Plan');
    assert.equal(note.args.body, 'Ship offline Cactus v2.2.2');
  }
});

test('parseFastPath defers open-ended reasoning to Cactus LLM', () => {
  const res = parseFastPath('Summarize what I discussed with Rahul last month and draft a follow-up');
  assert.equal(res.matched, false);
});

test('vector similarity and FTS5 sanitizer handle edge cases', () => {
  assert.ok(Math.abs(cosineSimilarity([1, 0], [1, 0]) - 1) < 1e-6);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(sanitizeFtsQuery('Hello, world! AND NOT test?'), '"hello"* OR "world"* OR "test"*');
  assert.equal(sanitizeFtsQuery('...'), '');
});
