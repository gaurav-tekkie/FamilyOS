import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export type FamilyMember = {
  id: string;
  name: string;
  uri?: string | null;
  role?: string;
  online: boolean;
  canArchive: boolean;
};

type FamilyCircleProps = {
  members: FamilyMember[];
  onArchive: (member: FamilyMember) => void;
  onEdit: (member: FamilyMember) => void;
};

export function FamilyCircle({ members, onArchive, onEdit }: FamilyCircleProps) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol
            ios="figure.2.and.child.holdinghands"
            android="diversity_1"
            size={22}
            color={stitchColors.secondary}
          />
          <Text style={styles.title}>Family Circle</Text>
        </View>
        <Text style={styles.count}>{members.length} {members.length === 1 ? 'Member' : 'Members'}</Text>
      </View>
      <View style={styles.list}>
        {members.map((member) => (
          <View key={member.id} style={styles.card}>
            <View style={styles.copy}>
              <View>
                {member.uri ? (
                  <Image accessibilityLabel={member.name} source={{ uri: member.uri }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.initials]}>
                    <Text style={styles.initialsLabel}>{member.name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                )}
                <View style={[styles.status, member.online ? styles.online : styles.offline]} />
              </View>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{member.name}</Text>
                {member.role ? <Text style={styles.role}>{member.role}</Text> : null}
              </View>
            </View>
            <View style={styles.actions}>
              {member.canArchive ? (
                <Pressable
                  accessibilityLabel={`Archive ${member.name}`}
                  accessibilityRole="button"
                  onPress={() => onArchive(member)}
                  style={styles.archive}>
                  <MaterialSymbol ios="archivebox" android="archive" size={28} color={stitchColors.outline} />
                </Pressable>
              ) : null}
              <Pressable accessibilityLabel={`Edit ${member.name}`} accessibilityRole="button" onPress={() => onEdit(member)} style={styles.edit}>
                <MaterialSymbol ios="chevron.right" android="chevron_right" size={20} color={stitchColors.onSurfaceVariant} />
              </Pressable>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
    paddingTop: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  count: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
  },
  list: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 14,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainerHighest,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: stitchColors.surfaceContainer,
    borderWidth: 2,
    borderColor: stitchColors.surfaceContainerLowest,
  },
  initials: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
  },
  initialsLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: stitchColors.onSecondaryFixedVariant,
  },
  status: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: stitchColors.surfaceContainerLowest,
  },
  online: {
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  offline: {
    backgroundColor: stitchColors.outline,
  },
  nameRow: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 4,
    minWidth: 0,
  },
  name: {
    alignSelf: 'stretch',
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  role: {
    maxWidth: '100%',
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
    backgroundColor: stitchColors.surfaceContainerHigh,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginLeft: 16,
  },
  archive: {
    padding: 10,
    borderRadius: 8,
  },
  edit: {
    padding: 10,
    borderRadius: 8,
  },
});
