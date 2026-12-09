import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  CACTUS_SPEECH_RECORDING_OPTIONS,
  ensureMicrophonePermission,
  speakOffline,
  transcribeAudioOffline,
} from '@/ai/voice/voice';
import { MessageBubble } from '@/components/ui/MessageBubble';
import { PillBadge } from '@/components/ui/PillBadge';
import { Colors, Fonts, MaxContentWidth, Radii, Spacing } from '@/constants/theme';
import { usePocketStore } from '@/store/pocket-store';
import type { ChatMessage } from '@/types/pocket';

const QUICK_PROMPTS = [
  'Remind me to call Rahul tomorrow at 10',
  'Remember that I prefer concise replies',
  'Note: Architecture kickoff: Local SQLite + Cactus Engine',
  'Show my open tasks',
];

export default function AssistantScreen() {
  const scheme = useColorScheme();
  const palette = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const messages = usePocketStore((s) => s.messages);
  const streamingText = usePocketStore((s) => s.streamingText);
  const isGenerating = usePocketStore((s) => s.isGenerating);
  const nativeLinked = usePocketStore((s) => s.nativeLinked);
  const installedModels = usePocketStore((s) => s.installedModels);
  const pendingConfirmations = usePocketStore((s) => s.pendingConfirmations);
  const errorBanner = usePocketStore((s) => s.errorBanner);
  const sendMessage = usePocketStore((s) => s.sendMessage);
  const clearConversation = usePocketStore((s) => s.clearConversation);
  const resolveConfirmation = usePocketStore((s) => s.resolveConfirmation);
  const dismissError = usePocketStore((s) => s.dismissError);

  const [input, setInput] = useState('');
  const [selectedImageUri, setSelectedImageUri] = useState<string | undefined>();
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recorder = useAudioRecorder(CACTUS_SPEECH_RECORDING_OPTIONS);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const activeChatModel =
    installedModels.find((m) => m.role === 'chat' && m.isActive) ??
    installedModels.find((m) => m.role === 'chat');

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    }
  }, [messages.length, streamingText]);

  const handleSend = async () => {
    const text = input.trim();
    if ((!text && !selectedImageUri) || isGenerating) return;
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    const image = selectedImageUri;
    setInput('');
    setSelectedImageUri(undefined);
    await sendMessage(text, image);
  };

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setSelectedImageUri(result.assets[0].uri);
    }
  };

  const handleToggleVoice = async () => {
    setVoiceError(null);
    if (Platform.OS === 'web') {
      setVoiceError('Offline Whisper/Moonshine microphone capture requires Android or iOS.');
      return;
    }

    if (!isRecording) {
      const granted = await ensureMicrophonePermission();
      if (!granted) {
        setVoiceError('Microphone permission denied.');
        return;
      }
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      return;
    }

    setIsRecording(false);
    setIsTranscribing(true);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        throw new Error('No audio recorded.');
      }
      const transcript = await transcribeAudioOffline(uri);
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      } else {
        setVoiceError('No speech detected in clip.');
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Offline transcription failed.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const renderData: ChatMessage[] = streamingText
    ? [
        ...messages,
        {
          id: 'streaming_live',
          conversationId: 'live',
          role: 'assistant',
          content: streamingText,
          route: 'cactus_llm',
          createdAt: new Date().toISOString(),
        },
      ]
    : messages;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.container}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: palette.border }]}>
            <View style={styles.headerLeft}>
              <Text style={[styles.title, { color: palette.text }]}>Pocket AI</Text>
              <View style={styles.badgeRow}>
                <PillBadge
                  label="100% OFFLINE"
                  color={palette.success}
                  backgroundColor={palette.successSoft}
                  mono
                />
                <PillBadge
                  label={
                    nativeLinked
                      ? activeChatModel
                        ? activeChatModel.name
                        : 'CACTUS READY · NO MODEL'
                      : 'FAST PATH · NO NATIVE BRIDGE'
                  }
                  color={nativeLinked ? palette.accent : palette.warning}
                  backgroundColor={nativeLinked ? palette.accentSoft : palette.warningSoft}
                  mono
                />
              </View>
            </View>
            {messages.length > 0 && (
              <Pressable
                onPress={clearConversation}
                hitSlop={8}
                style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}>
                <Ionicons name="trash-outline" size={18} color={palette.textSecondary} />
              </Pressable>
            )}
          </View>

          {(errorBanner || voiceError) && (
            <View
              style={[
                styles.banner,
                { backgroundColor: palette.warningSoft, borderColor: palette.warning },
              ]}>
              <Text style={[styles.bannerText, { color: palette.text }]}>
                {voiceError || errorBanner}
              </Text>
              <Pressable
                onPress={() => {
                  setVoiceError(null);
                  dismissError();
                }}>
                <Ionicons name="close" size={16} color={palette.text} />
              </Pressable>
            </View>
          )}

          {/* Messages or Empty State */}
          {renderData.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View style={[styles.heroOrb, { backgroundColor: palette.accentSoft }]}>
                <Ionicons name="hardware-chip" size={28} color={palette.accent} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                Private On-Device Intelligence
              </Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                Fast-path commands execute locally in under 5ms via SQLite FTS5. Complex reasoning,
                vision, and voice run privately on Cactus Engine without internet.
              </Text>

              <View style={styles.promptsWrap}>
                {QUICK_PROMPTS.map((prompt) => (
                  <Pressable
                    key={prompt}
                    onPress={() => sendMessage(prompt)}
                    style={[
                      styles.promptChip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}>
                    <Ionicons name="flash-outline" size={14} color={palette.accent} />
                    <Text style={[styles.promptText, { color: palette.text }]} numberOfLines={2}>
                      {prompt}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={renderData}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <MessageBubble
                  message={item}
                  palette={palette}
                  onSpeak={item.role === 'assistant' ? speakOffline : undefined}
                />
              )}
            />
          )}

          {/* Pending Confirmations */}
          {pendingConfirmations.map((conf) => (
            <View
              key={conf.id}
              style={[
                styles.confirmCard,
                { backgroundColor: palette.surfaceElevated, borderColor: palette.warning },
              ]}>
              <View style={styles.confirmHeader}>
                <Ionicons name="shield-checkmark-outline" size={18} color={palette.warning} />
                <Text style={[styles.confirmTitle, { color: palette.text }]}>
                  Permission Required: {conf.toolName}
                </Text>
              </View>
              <Text style={[styles.confirmSub, { color: palette.textSecondary }]}>
                {conf.summary}
              </Text>
              <View style={styles.confirmActions}>
                <Pressable
                  onPress={() => resolveConfirmation(conf.id, false)}
                  style={[styles.confirmBtn, { backgroundColor: palette.surface }]}>
                  <Text style={{ color: palette.textSecondary, fontWeight: '600' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => resolveConfirmation(conf.id, true)}
                  style={[styles.confirmBtn, { backgroundColor: palette.danger }]}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Approve</Text>
                </Pressable>
              </View>
            </View>
          ))}

          {/* Attached Image Preview */}
          {selectedImageUri && (
            <View
              style={[
                styles.previewBar,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}>
              <Image source={{ uri: selectedImageUri }} style={styles.previewThumb} />
              <Text style={[styles.previewLabel, { color: palette.textSecondary }]}>
                Image attached for local vision
              </Text>
              <Pressable onPress={() => setSelectedImageUri(undefined)}>
                <Ionicons name="close-circle" size={20} color={palette.textMuted} />
              </Pressable>
            </View>
          )}

          {/* Composer */}
          <View
            style={[
              styles.composer,
              { backgroundColor: palette.surface, borderTopColor: palette.border },
            ]}>
            <Pressable
              onPress={handlePickImage}
              style={[styles.actionBtn, { backgroundColor: palette.surfaceElevated }]}
              accessibilityLabel="Attach image">
              <Ionicons name="image-outline" size={20} color={palette.textSecondary} />
            </Pressable>

            <Pressable
              onPress={handleToggleVoice}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: isRecording ? palette.dangerSoft : palette.surfaceElevated,
                },
              ]}
              accessibilityLabel="Record offline voice">
              {isTranscribing ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <Ionicons
                  name={isRecording ? 'stop-circle' : 'mic-outline'}
                  size={20}
                  color={isRecording ? palette.danger : palette.textSecondary}
                />
              )}
            </Pressable>

            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={isRecording ? 'Listening offline...' : 'Ask or command Pocket AI...'}
              placeholderTextColor={palette.textMuted}
              multiline
              style={[styles.input, { color: palette.text }]}
              onSubmitEditing={handleSend}
            />

            <Pressable
              onPress={handleSend}
              disabled={isGenerating || (!input.trim() && !selectedImageUri)}
              style={[
                styles.sendBtn,
                {
                  backgroundColor:
                    isGenerating || (!input.trim() && !selectedImageUri)
                      ? palette.surfaceElevated
                      : palette.accent,
                },
              ]}>
              {isGenerating ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <Ionicons
                  name="arrow-up"
                  size={18}
                  color={
                    !input.trim() && !selectedImageUri
                      ? palette.textMuted
                      : palette.accentForeground
                  }
                />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: 1,
  },
  headerLeft: {
    gap: 6,
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: Spacing.three,
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: Spacing.two,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  heroOrb: {
    width: 58,
    height: 58,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 420,
  },
  promptsWrap: {
    width: '100%',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  promptText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  listContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
  },
  confirmCard: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: Spacing.two,
  },
  confirmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  confirmSub: {
    fontSize: 13,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  confirmBtn: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 8,
    borderRadius: Radii.sm,
  },
  previewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderTopWidth: 1,
  },
  previewThumb: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
  },
  previewLabel: {
    flex: 1,
    fontSize: 12,
    fontFamily: Fonts.mono,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderTopWidth: 1,
  },
  actionBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 110,
    fontSize: 15,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
