import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export type FamilyFace = {
  id: string;
  name: string;
  uri?: string | null;
};

type FamilyHeroProps = {
  familyName: string;
  memberCount: number;
  executorCount: number;
  faces: FamilyFace[];
  onRename: () => void;
  onPulse?: () => void;
};

export function FamilyHero({ familyName, memberCount, executorCount, faces, onRename, onPulse }: FamilyHeroProps) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.place}>
          <MaterialSymbol ios="house" android="home" size={16} color={stitchColors.onTertiaryContainer} />
          <Text style={styles.placeLabel}>Current family</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onRename}>
          <Text style={styles.sync}>Rename</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{familyName}</Text>
      <View style={styles.pills}>
        <View style={styles.membersPill}>
          <View style={styles.blueDot} />
          <Text style={styles.membersLabel}>
            {memberCount} Active {memberCount === 1 ? 'Member' : 'Members'}
          </Text>
        </View>
        <View style={styles.executorPill}>
          <MaterialSymbol ios="key" android="key" size={14} color={stitchColors.secondary} />
          <Text style={styles.executorLabel}>
            {executorCount} Trusted {executorCount === 1 ? 'Executor' : 'Executors'}
          </Text>
        </View>
      </View>
      <View style={styles.bottom}>
        <View style={styles.faces}>
          {faces.map((face) => (
            <View key={face.id}>
              {face.uri ? (
                <Image accessibilityLabel={face.name} source={{ uri: face.uri }} style={styles.face} />
              ) : (
                <View style={[styles.face, styles.initials]}>
                  <Text style={styles.initialsLabel}>{initials(face.name)}</Text>
                </View>
              )}
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={onPulse} style={({ pressed }) => [styles.pulse, pressed && styles.pressed]}>
          <MaterialSymbol ios="house" android="emergency_home" size={18} color={stitchColors.onSecondary} />
          <Text style={styles.pulseLabel}>"I'm Safe" Pulse</Text>
        </Pressable>
      </View>
    </View>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainerHighest,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  placeLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.55,
    fontWeight: '700',
    color: stitchColors.onTertiaryContainer,
    textTransform: 'uppercase',
  },
  sync: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
    backgroundColor: stitchColors.surfaceContainerHigh,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  membersPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(218, 226, 253, 0.3)',
  },
  blueDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2563EB',
  },
  membersLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: stitchColors.onPrimaryFixed,
  },
  executorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 218, 210, 0.4)',
  },
  executorLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: stitchColors.onSecondaryFixedVariant,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
  },
  face: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginLeft: -8,
    borderWidth: 2,
    borderColor: stitchColors.surfaceContainerLowest,
    backgroundColor: stitchColors.surfaceContainer,
  },
  initials: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
  },
  initialsLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    fontWeight: '700',
    color: stitchColors.onSecondaryFixedVariant,
  },
  offline: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: stitchColors.outline,
    borderWidth: 1.5,
    borderColor: stitchColors.surfaceContainerLowest,
  },
  pulse: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: stitchColors.secondary,
  },
  pressed: {
    transform: [{ scale: 0.95 }],
  },
  pulseLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    color: stitchColors.onSecondary,
  },
});
