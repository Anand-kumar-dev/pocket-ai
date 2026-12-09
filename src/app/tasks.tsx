import { useState } from 'react';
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

import { parseSimpleDueDate } from '@/agent/fast-path';
import { PillBadge } from '@/components/ui/PillBadge';
import { Colors, Fonts, MaxContentWidth, Radii, Spacing } from '@/constants/theme';
import { usePocketStore } from '@/store/pocket-store';

export default function TasksScreen() {
  const scheme = useColorScheme();
  const palette = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const tasks = usePocketStore((s) => s.tasks);
  const addTask = usePocketStore((s) => s.addTask);
  const toggleTask = usePocketStore((s) => s.toggleTask);
  const deleteTask = usePocketStore((s) => s.deleteTask);

  const [title, setTitle] = useState('');
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');

  const visibleTasks = tasks.filter((t) => {
    if (filter === 'open') return !t.completed;
    if (filter === 'done') return t.completed;
    return true;
  });

  const handleAdd = async () => {
    if (!title.trim()) return;
    const dueAt = parseSimpleDueDate(title);
    await addTask(title.trim(), dueAt);
    setTitle('');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={styles.container}>
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          <Text style={[styles.title, { color: palette.text }]}>Offline Tasks</Text>
          <PillBadge
            label={`${tasks.filter((t) => !t.completed).length} OPEN`}
            color={palette.accent}
            backgroundColor={palette.accentSoft}
            mono
          />
        </View>

        <View
          style={[
            styles.addRow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder='Add task (e.g. "Submit taxes tomorrow at 10")'
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { color: palette.text }]}
            onSubmitEditing={handleAdd}
          />
          <Pressable
            onPress={handleAdd}
            style={[styles.addBtn, { backgroundColor: palette.accent }]}>
            <Ionicons name="add" size={20} color={palette.accentForeground} />
          </Pressable>
        </View>

        <View style={styles.filterRow}>
          {(['open', 'done', 'all'] as const).map((f) => {
            const active = filter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.accentSoft : palette.surfaceElevated,
                  },
                ]}>
                <Text
                  style={{
                    color: active ? palette.accent : palette.textMuted,
                    fontSize: 12,
                    fontWeight: '600',
                    textTransform: 'capitalize',
                  }}>
                  {f}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <FlatList
          data={visibleTasks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: palette.textMuted }]}>
              No {filter === 'all' ? '' : `${filter} `}tasks yet.
            </Text>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.taskCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}>
              <Pressable onPress={() => toggleTask(item.id)} hitSlop={8}>
                <Ionicons
                  name={item.completed ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={item.completed ? palette.success : palette.textMuted}
                />
              </Pressable>
              <View style={styles.taskBody}>
                <Text
                  style={[
                    styles.taskTitle,
                    {
                      color: item.completed ? palette.textMuted : palette.text,
                      textDecorationLine: item.completed ? 'line-through' : 'none',
                    },
                  ]}>
                  {item.title}
                </Text>
                {item.dueAt && (
                  <Text style={[styles.dueText, { color: palette.textMuted }]}>
                    Due {new Date(item.dueAt).toLocaleString()}
                    {item.notificationId ? ' · local alert set' : ''}
                  </Text>
                )}
              </View>
              <Pressable onPress={() => deleteTask(item.id)} hitSlop={8}>
                <Ionicons name="trash-outline" size={16} color={palette.textMuted} />
              </Pressable>
            </View>
          )}
        />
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
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: Spacing.two,
    marginBottom: Spacing.two + 4,
  },
  input: {
    flex: 1,
    fontSize: 14,
  },
  addBtn: {
    width: 34,
    height: 34,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.three,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  listContent: {
    paddingBottom: Spacing.five,
    gap: Spacing.two + 2,
  },
  empty: {
    textAlign: 'center',
    marginTop: Spacing.five,
    fontSize: 14,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.three,
  },
  taskBody: {
    flex: 1,
    gap: 3,
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  dueText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
  },
});
