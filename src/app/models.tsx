import { Ionicons } from '@expo/vector-icons';
import * as Device from 'expo-device';
import { FlatList, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MODEL_CATALOG } from '@/ai/models/catalog';
import { getAvailableDiskMb } from '@/ai/models/downloader';
import { PillBadge } from '@/components/ui/PillBadge';
import { Colors, Fonts, MaxContentWidth, Radii, Spacing } from '@/constants/theme';
import { usePocketStore } from '@/store/pocket-store';

export default function ModelsScreen() {
  const scheme = useColorScheme();
  const palette = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const nativeLinked = usePocketStore((s) => s.nativeLinked);
  const deviceProfile = usePocketStore((s) => s.deviceProfile);
  const installedModels = usePocketStore((s) => s.installedModels);
  const downloadProgress = usePocketStore((s) => s.downloadProgress);
  const errorBanner = usePocketStore((s) => s.errorBanner);
  const downloadModel = usePocketStore((s) => s.downloadModel);
  const activateModel = usePocketStore((s) => s.activateModel);
  const removeModel = usePocketStore((s) => s.removeModel);

  const diskFreeMb = getAvailableDiskMb();
  const ramGb = Device.totalMemory ? (Device.totalMemory / 1024 ** 3).toFixed(1) : 'N/A';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={styles.container}>
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          <Text style={[styles.title, { color: palette.text }]}>Offline Models</Text>
          <PillBadge
            label={`PROFILE: ${deviceProfile.toUpperCase()}`}
            color={palette.accent}
            backgroundColor={palette.accentSoft}
            mono
          />
        </View>

        <FlatList
          data={MODEL_CATALOG}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.topCards}>
              <View
                style={[
                  styles.statusCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <View style={styles.statusRow}>
                  <Ionicons
                    name={nativeLinked ? 'checkmark-circle' : 'alert-circle-outline'}
                    size={18}
                    color={nativeLinked ? palette.success : palette.warning}
                  />
                  <Text style={[styles.statusTitle, { color: palette.text }]}>
                    {nativeLinked
                      ? 'Cactus Engine v2.2.2 Native Bridge Linked'
                      : 'Running in Managed / Web Preview'}
                  </Text>
                </View>
                <Text style={[styles.statusSub, { color: palette.textSecondary }]}>
                  {nativeLinked
                    ? 'On-device LLM, Vision, STT, and Embeddings run 100% locally via C FFI.'
                    : 'Run scripts/setup-cactus-native and build a dev client (`eas build --profile development` or `npx expo run:android`) to enable native Cactus inference.'}
                </Text>
                <Text style={[styles.metricsText, { color: palette.textMuted }]}>
                  RAM: {ramGb} GB · Free Storage:{' '}
                  {diskFreeMb != null ? `${(diskFreeMb / 1024).toFixed(1)} GB` : 'N/A'} · Installed:{' '}
                  {installedModels.length}
                </Text>
              </View>

              {errorBanner && (
                <View
                  style={[
                    styles.errorCard,
                    { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
                  ]}>
                  <Text style={{ color: palette.text, fontSize: 13 }}>{errorBanner}</Text>
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const installed = installedModels.find((m) => m.id === item.id);
            const progress = downloadProgress[item.id];
            const isRecommended = item.recommendedProfile === deviceProfile;

            return (
              <View
                style={[
                  styles.modelCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <View style={styles.modelTop}>
                  <View style={styles.modelTitles}>
                    <Text style={[styles.modelName, { color: palette.text }]}>{item.name}</Text>
                    <Text style={[styles.modelFamily, { color: palette.textMuted }]}>
                      {item.family} · {item.role.toUpperCase()} · {item.sizeMb} MB · {item.minRamGb}GB+ RAM
                    </Text>
                  </View>
                  {isRecommended && (
                    <PillBadge
                      label="BEST FIT"
                      color={palette.accent}
                      backgroundColor={palette.accentSoft}
                      mono
                    />
                  )}
                </View>

                <Text style={[styles.modelDesc, { color: palette.textSecondary }]}>
                  {item.description}
                </Text>

                <View style={styles.capsRow}>
                  {item.supportsTools && (
                    <PillBadge
                      label="TOOLS"
                      color={palette.fastPath}
                      backgroundColor={palette.fastPathSoft}
                      mono
                    />
                  )}
                  {item.supportsVision && (
                    <PillBadge
                      label="VISION"
                      color={palette.accent}
                      backgroundColor={palette.accentSoft}
                      mono
                    />
                  )}
                  {item.supportsAudio && (
                    <PillBadge
                      label="AUDIO"
                      color={palette.success}
                      backgroundColor={palette.successSoft}
                      mono
                    />
                  )}
                </View>

                {progress != null ? (
                  <View style={styles.progressWrap}>
                    <View
                      style={[
                        styles.progressTrack,
                        { backgroundColor: palette.surfaceElevated },
                      ]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: palette.accent,
                            width: `${Math.round(progress * 100)}%`,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.progressLabel, { color: palette.textMuted }]}>
                      {Math.round(progress * 100)}%
                    </Text>
                  </View>
                ) : installed ? (
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => activateModel(installed)}
                      style={[
                        styles.btn,
                        {
                          backgroundColor: installed.isActive
                            ? palette.successSoft
                            : palette.accent,
                        },
                      ]}>
                      <Text
                        style={{
                          color: installed.isActive ? palette.success : palette.accentForeground,
                          fontWeight: '700',
                          fontSize: 13,
                        }}>
                        {installed.isActive ? 'Active' : 'Set Active'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => removeModel(installed)}
                      style={[styles.btn, { backgroundColor: palette.surfaceElevated }]}>
                      <Text style={{ color: palette.danger, fontWeight: '600', fontSize: 13 }}>
                        Remove
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => downloadModel(item)}
                    style={[styles.btn, { backgroundColor: palette.surfaceElevated }]}>
                    <Ionicons name="cloud-download-outline" size={16} color={palette.accent} />
                    <Text style={{ color: palette.text, fontWeight: '600', fontSize: 13 }}>
                      Download for Offline Use ({item.sizeMb} MB)
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          }}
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
  listContent: {
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  topCards: {
    gap: Spacing.two,
  },
  statusCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.three,
    gap: 6,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  metricsText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    marginTop: 2,
  },
  errorCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.three,
  },
  modelCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
  modelTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  modelTitles: {
    flex: 1,
    gap: 2,
  },
  modelName: {
    fontSize: 16,
    fontWeight: '700',
  },
  modelFamily: {
    fontFamily: Fonts.mono,
    fontSize: 11,
  },
  modelDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  capsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  progressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  progressLabel: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    width: 40,
    textAlign: 'right',
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderRadius: Radii.sm,
  },
});
