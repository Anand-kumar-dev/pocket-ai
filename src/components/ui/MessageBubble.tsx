import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radii, Spacing, type ThemePalette } from '@/constants/theme';
import type { ChatMessage } from '@/types/pocket';

import { PillBadge } from './PillBadge';

interface MessageBubbleProps {
  message: ChatMessage;
  palette: ThemePalette;
  onSpeak?: (text: string) => void;
}

export function MessageBubble({ message, palette, onSpeak }: MessageBubbleProps) {
  const isUser = message.role === 'user';

  const routeLabel =
    message.route === 'fast_path'
      ? 'FAST PATH'
      : message.route === 'cactus_llm'
        ? 'CACTUS LOCAL'
        : 'SYSTEM';

  const routeColors =
    message.route === 'fast_path'
      ? { fg: palette.fastPath, bg: palette.fastPathSoft }
      : { fg: palette.accent, bg: palette.accentSoft };

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
      <View
        style={[
          styles.bubble,
          isUser
            ? { backgroundColor: palette.accent, borderColor: palette.accent }
            : { backgroundColor: palette.surface, borderColor: palette.border },
        ]}>
        {!isUser && (
          <View style={styles.metaRow}>
            <PillBadge label={routeLabel} color={routeColors.fg} backgroundColor={routeColors.bg} mono />
            {message.latencyMs != null && (
              <Text style={[styles.metric, { color: palette.textMuted }]}>
                {message.latencyMs}ms
                {message.tokensPerSec ? ` · ${message.tokensPerSec.toFixed(1)} tok/s` : ''}
              </Text>
            )}
            {onSpeak && (
              <Pressable
                onPress={() => onSpeak(message.content)}
                hitSlop={8}
                style={styles.speakButton}
                accessibilityLabel="Read response aloud">
                <Ionicons name="volume-medium-outline" size={16} color={palette.textMuted} />
              </Pressable>
            )}
          </View>
        )}

        {message.imageUri && (
          <Image source={{ uri: message.imageUri }} style={styles.attachmentImage} contentFit="cover" />
        )}

        <Text
          selectable
          style={[
            styles.body,
            { color: isUser ? palette.accentForeground : palette.text },
          ]}>
          {message.content}
        </Text>

        {message.toolCalls && message.toolCalls.length > 0 && (
          <View style={styles.toolsWrap}>
            {message.toolCalls.map((tc) => (
              <View
                key={tc.id}
                style={[
                  styles.toolChip,
                  {
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.border,
                  },
                ]}>
                <Ionicons
                  name={tc.status === 'executed' ? 'checkmark-circle' : 'shield-outline'}
                  size={13}
                  color={tc.status === 'executed' ? palette.success : palette.warning}
                />
                <Text style={[styles.toolText, { color: palette.textSecondary }]}>
                  {tc.name} ({tc.status})
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    marginBottom: Spacing.three,
  },
  rowUser: {
    alignItems: 'flex-end',
  },
  rowAssistant: {
    alignItems: 'flex-start',
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: Radii.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    gap: Spacing.two,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  metric: {
    fontFamily: Fonts.mono,
    fontSize: 11,
  },
  speakButton: {
    marginLeft: 'auto',
    padding: 2,
  },
  attachmentImage: {
    width: 220,
    height: 150,
    borderRadius: Radii.md,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
  },
  toolsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  toolChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.sm,
    borderWidth: 1,
  },
  toolText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
  },
});
