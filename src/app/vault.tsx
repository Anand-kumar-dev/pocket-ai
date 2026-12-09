import { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PillBadge } from '@/components/ui/PillBadge';
import { Colors, Fonts, MaxContentWidth, Radii, Spacing } from '@/constants/theme';
import { MemoriesRepo, NotesRepo } from '@/database/repositories';
import { usePocketStore } from '@/store/pocket-store';
import type { MemoryCategory, MemoryItem, NoteItem } from '@/types/pocket';

const CATEGORIES: MemoryCategory[] = ['fact', 'preference', 'person', 'project', 'context'];

export default function VaultScreen() {
  const scheme = useColorScheme();
  const palette = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const memories = usePocketStore((s) => s.memories);
  const notes = usePocketStore((s) => s.notes);
  const addMemory = usePocketStore((s) => s.addMemory);
  const deleteMemory = usePocketStore((s) => s.deleteMemory);
  const addNote = usePocketStore((s) => s.addNote);
  const deleteNote = usePocketStore((s) => s.deleteNote);

  const [tab, setTab] = useState<'memories' | 'notes'>('memories');
  const [query, setQuery] = useState('');
  const [filteredMemories, setFilteredMemories] = useState<MemoryItem[]>(memories);
  const [filteredNotes, setFilteredNotes] = useState<NoteItem[]>(notes);

  const [newContent, setNewContent] = useState('');
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<MemoryCategory>('fact');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!query.trim()) {
        if (!cancelled) {
          setFilteredMemories(memories);
          setFilteredNotes(notes);
        }
        return;
      }
      const [mems, foundNotes] = await Promise.all([
        MemoriesRepo.search(query, null, 30),
        NotesRepo.search(query, 30),
      ]);
      if (!cancelled) {
        setFilteredMemories(mems);
        setFilteredNotes(foundNotes);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [query, memories, notes]);

  const handleCreate = async () => {
    if (tab === 'memories') {
      if (!newContent.trim()) return;
      await addMemory(newContent.trim(), selectedCategory);
      setNewContent('');
      return;
    }
    if (!newNoteTitle.trim() || !newContent.trim()) return;
    await addNote(newNoteTitle.trim(), newContent.trim());
    setNewNoteTitle('');
    setNewContent('');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={styles.container}>
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          <Text style={[styles.title, { color: palette.text }]}>Local Vault</Text>
          <PillBadge
            label="SQLITE FTS5"
            color={palette.fastPath}
            backgroundColor={palette.fastPathSoft}
            mono
          />
        </View>

        {/* Segmented Switch */}
        <View style={[styles.segmentWrap, { backgroundColor: palette.surfaceElevated }]}>
          {(['memories', 'notes'] as const).map((key) => {
            const active = tab === key;
            const count = key === 'memories' ? memories.length : notes.length;
            return (
              <Pressable
                key={key}
                onPress={() => setTab(key)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: palette.surface },
                ]}>
                <Text
                  style={{
                    color: active ? palette.text : palette.textMuted,
                    fontWeight: '600',
                    fontSize: 13,
                  }}>
                  {key === 'memories' ? `Memories (${count})` : `Notes (${count})`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Search Input */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <Ionicons name="search" size={16} color={palette.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search offline ${tab}...`}
            placeholderTextColor={palette.textMuted}
            style={[styles.searchInput, { color: palette.text }]}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={16} color={palette.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Quick Add Card */}
        <View
          style={[
            styles.addCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          {tab === 'notes' ? (
            <TextInput
              value={newNoteTitle}
              onChangeText={setNewNoteTitle}
              placeholder="Note title"
              placeholderTextColor={palette.textMuted}
              style={[styles.cardInput, { color: palette.text, borderBottomColor: palette.border }]}
            />
          ) : (
            <View style={styles.catRow}>
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setSelectedCategory(cat)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: active ? palette.accentSoft : palette.surfaceElevated,
                      },
                    ]}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '600',
                        color: active ? palette.accent : palette.textMuted,
                      }}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={styles.addRow}>
            <TextInput
              value={newContent}
              onChangeText={setNewContent}
              placeholder={
                tab === 'memories'
                  ? 'Save a personal fact or preference...'
                  : 'Write local note content...'
              }
              placeholderTextColor={palette.textMuted}
              multiline
              style={[styles.addInput, { color: palette.text }]}
            />
            <Pressable
              onPress={handleCreate}
              style={[styles.addBtn, { backgroundColor: palette.accent }]}>
              <Ionicons name="add" size={20} color={palette.accentForeground} />
            </Pressable>
          </View>
        </View>

        {/* List */}
        {tab === 'memories' ? (
          <FlatList
            data={filteredMemories}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: palette.textMuted }]}>
                No memories stored yet. Tell the assistant &ldquo;Remember that...&rdquo; or add one above.
              </Text>
            }
            renderItem={({ item }) => (
              <View
                style={[
                  styles.itemCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <View style={styles.itemHeader}>
                  <PillBadge
                    label={item.category.toUpperCase()}
                    color={palette.accent}
                    backgroundColor={palette.accentSoft}
                    mono
                  />
                  <Pressable onPress={() => deleteMemory(item.id)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={palette.textMuted} />
                  </Pressable>
                </View>
                <Text style={[styles.itemBody, { color: palette.text }]}>{item.content}</Text>
                <Text style={[styles.itemDate, { color: palette.textMuted }]}>
                  {new Date(item.updatedAt).toLocaleDateString()}
                  {item.embedding ? ' · vectorized' : ''}
                </Text>
              </View>
            )}
          />
        ) : (
          <FlatList
            data={filteredNotes}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: palette.textMuted }]}>
                No offline notes yet. Create one above or tell the assistant &ldquo;Note: ...&rdquo;.
              </Text>
            }
            renderItem={({ item }) => (
              <View
                style={[
                  styles.itemCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <View style={styles.itemHeader}>
                  <Text style={[styles.noteTitle, { color: palette.text }]}>{item.title}</Text>
                  <Pressable onPress={() => deleteNote(item.id)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={palette.textMuted} />
                  </Pressable>
                </View>
                <Text style={[styles.itemBody, { color: palette.textSecondary }]}>{item.body}</Text>
                <Text style={[styles.itemDate, { color: palette.textMuted }]}>
                  {new Date(item.updatedAt).toLocaleDateString()}
                </Text>
              </View>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.three,
    borderBottomWidth: 1,
    marginBottom: Spacing.three,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: Radii.md,
    padding: 4,
    marginBottom: Spacing.two + 4,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radii.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: Spacing.two + 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  addCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.two + 4,
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  cardInput: {
    fontSize: 14,
    fontWeight: '600',
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  catRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  addInput: {
    flex: 1,
    fontSize: 14,
    maxHeight: 80,
  },
  addBtn: {
    width: 34,
    height: 34,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingBottom: Spacing.five,
    gap: Spacing.two + 2,
  },
  empty: {
    textAlign: 'center',
    marginTop: Spacing.five,
    fontSize: 14,
    lineHeight: 20,
  },
  itemCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.three,
    gap: 8,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noteTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  itemBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  itemDate: {
    fontFamily: Fonts.mono,
    fontSize: 11,
  },
});
