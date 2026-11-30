import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyReleaseRule } from '@/lib/legacy/api';

const GATES: {
  ios: SFSymbol;
  android: AndroidSymbol;
  iconBg: string;
  iconColor: string;
  title: string;
  badgeColor: string;
  badgeBg: string;
}[] = [
  {
    ios: 'person.2.badge.plus',
    android: 'group_add',
    iconBg: 'rgba(255, 218, 210, 0.5)',
    iconColor: stitchColors.secondary,
    title: 'Approvals',
    badgeColor: stitchColors.onSurfaceVariant,
    badgeBg: stitchColors.surfaceContainerHigh,
  },
  {
    ios: 'timer',
    android: 'timer',
    iconBg: 'rgba(111, 251, 190, 0.3)',
    iconColor: stitchColors.onTertiaryContainer,
    title: 'Inactivity',
    badgeColor: stitchColors.onTertiaryContainer,
    badgeBg: 'rgba(111, 251, 190, 0.3)',
  },
  {
    ios: 'lock.open',
    android: 'lock_open',
    iconBg: stitchColors.primaryFixed,
    iconColor: stitchColors.primaryContainer,
    title: 'Owner release',
    badgeColor: stitchColors.secondary,
    badgeBg: 'rgba(255, 218, 210, 0.5)',
  },
];

type ReleaseConditionsProps = {
  rule: LegacyReleaseRule | null;
  onEdit: () => void;
};

export function ReleaseConditions({ rule, onEdit }: ReleaseConditionsProps) {
  const gates = rule
    ? [
        { ...GATES[0], title: `${rule.requiredApprovals} approvals`, badge: rule.status },
        { ...GATES[1], title: rule.inactivityDays == null ? 'No inactivity gate' : `${rule.inactivityDays}d inactive`, badge: 'Inactivity' },
        { ...GATES[2], title: 'Owner release', badge: rule.ownerReleaseEnabled ? 'Enabled' : 'Off' },
      ]
    : GATES.map((gate) => ({ ...gate, badge: 'Not set' }));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol ios="checkmark.shield" android="verified_user" size={18} color={stitchColors.secondary} />
          <Text style={styles.title}>Release Conditions</Text>
        </View>
        <Pressable accessibilityLabel="Edit release conditions" accessibilityRole="button" onPress={onEdit}>
          <Text style={styles.rules}>Gate Rules</Text>
        </Pressable>
      </View>
      <View style={styles.grid}>
        {gates.map((gate) => (
          <View key={gate.title} style={styles.gate}>
            <View style={[styles.icon, { backgroundColor: gate.iconBg }]}>
              <MaterialSymbol ios={gate.ios} android={gate.android} size={15} color={gate.iconColor} />
            </View>
            <Text style={styles.gateTitle} numberOfLines={1}>
              {gate.title}
            </Text>
            <Text style={[styles.badge, { color: gate.badgeColor, backgroundColor: gate.badgeBg }]}>{gate.badge}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(234, 232, 228, 0.4)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.55,
    fontWeight: '600',
    color: stitchColors.secondary,
    textTransform: 'uppercase',
  },
  rules: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.secondary,
    textDecorationLine: 'underline',
  },
  grid: {
    flexDirection: 'row',
    gap: 8,
  },
  gate: {
    flex: 1,
    alignItems: 'center',
    padding: 8,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: 'rgba(234, 232, 228, 0.5)',
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  gateTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.onSurface,
    textAlign: 'center',
  },
  badge: {
    marginTop: 2,
    overflow: 'hidden',
    paddingHorizontal: 4,
    borderRadius: 999,
    fontFamily: stitchFontFamily,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
  },
});
