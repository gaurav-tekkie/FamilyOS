import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

const TEAL = '#0B4D47';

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
  onOpenMember?: (memberId: string) => void;
};

export function FamilyHero({ familyName, memberCount, executorCount, faces, onRename, onPulse, onOpenMember }: FamilyHeroProps) {
  const { width } = useWindowDimensions();
  const stacked = width < 420;
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.place}>
          <MaterialSymbol ios="house" android="home" size={16} color={TEAL} />
          <Text style={styles.placeLabel}>Current family</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onRename} style={styles.rename}>
          <MaterialSymbol ios="pencil" android="edit" size={14} color="#3D4F4B" />
          <Text style={styles.renameLabel}>Rename</Text>
        </Pressable>
      </View>
      <View style={[styles.body, stacked && styles.bodyStacked]}>
        <View style={styles.copy}>
          <Text style={styles.title}>{familyName}</Text>
          <View style={styles.pills}>
            <View style={styles.membersPill}>
              <MaterialSymbol ios="person.2.fill" android="group" size={14} color="#3D5A80" />
              <Text style={styles.membersLabel}>
                {memberCount} Active {memberCount === 1 ? 'Member' : 'Members'}
              </Text>
            </View>
            <View style={styles.executorPill}>
              <MaterialSymbol ios="checkmark.shield" android="verified_user" size={14} color="#C45C26" />
              <Text style={styles.executorLabel}>
                {executorCount} Trusted {executorCount === 1 ? 'Executor' : 'Executors'}
              </Text>
            </View>
          </View>
          <View style={styles.faces}>
            {faces.map((face, index) => (
              <Pressable
                key={face.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${face.name}`}
                onPress={() => onOpenMember?.(face.id)}
                style={[styles.facePress, { zIndex: index + 1 }]}>
                {face.uri ? (
                  <Image accessibilityLabel={face.name} source={{ uri: face.uri }} style={styles.face} />
                ) : (
                  <View style={[styles.face, styles.initials]}>
                    <Text style={styles.initialsLabel}>{initials(face.name)}</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </View>
        </View>
        <View style={[styles.aside, stacked && styles.asideStacked]}>
          <View style={styles.art}>
            <MaterialSymbol ios="house" android="home" size={42} color="#7BC4A8" />
            <View style={styles.heart}>
              <MaterialSymbol ios="heart.fill" android="favorite" size={16} color="#E8A15A" />
            </View>
          </View>
          <Pressable accessibilityRole="button" onPress={onPulse} style={({ pressed }) => [styles.pulse, pressed && styles.pressed]}>
            <MaterialSymbol ios="checkmark.shield" android="health_and_safety" size={16} color="#FFFFFF" />
            <Text style={styles.pulseLabel}>{`"I'm Safe" Pulse`}</Text>
          </Pressable>
        </View>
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
    borderRadius: 20,
    backgroundColor: '#E5F3F0',
    padding: 16,
    gap: 14,
    overflow: 'hidden',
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
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    fontWeight: '700',
    color: TEAL,
    textTransform: 'uppercase',
  },
  rename: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  renameLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#3D4F4B',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  bodyStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 10,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: '#1B1C1A',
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
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  membersLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  executorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FDE8DC',
  },
  executorLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
  },
  facePress: {
    marginLeft: -8,
  },
  face: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#E5F3F0',
    backgroundColor: '#FFFFFF',
  },
  initials: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FDE8DC',
  },
  initialsLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    fontWeight: '700',
    color: '#C45C26',
  },
  aside: {
    alignItems: 'flex-end',
    gap: 10,
    flexShrink: 0,
  },
  asideStacked: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  art: {
    width: 72,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heart: {
    position: 'absolute',
    bottom: 8,
  },
  pulse: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#C45C26',
  },
  pressed: {
    opacity: 0.92,
  },
  pulseLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
