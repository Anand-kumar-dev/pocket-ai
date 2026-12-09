import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Radii, Spacing } from '@/constants/theme';

interface PillBadgeProps {
  label: string;
  color: string;
  backgroundColor: string;
  mono?: boolean;
}

export function PillBadge({ label, color, backgroundColor, mono = false }: PillBadgeProps) {
  return (
    <View style={[styles.badge, { backgroundColor }]}>
      <Text
        style={[
          styles.label,
          { color, fontFamily: mono ? Fonts.mono : Fonts.sans },
        ]}
        numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
