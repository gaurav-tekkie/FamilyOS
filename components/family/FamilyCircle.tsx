import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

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
          <MaterialSymbol ios="person.2.fill" android="group" size={20} color="#C45C26" />
          <Text style={styles.title}>Family Circle</Text>
        </View>
        <Text style={styles.count}>{members.length} {members.length === 1 ? 'Member' : 'Members'}</Text>
      </View>
      <View style={styles.list}>
        {members.map((member, index) => (
          <View key={member.id} style={[styles.row, index < members.length - 1 && styles.rowBorder]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${member.name}`} onPress={() => onEdit(member)} style={styles.copy}>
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
            </Pressable>
            <View style={styles.actions}>
              {member.canArchive ? (
                <Pressable
                  accessibilityLabel={`Archive ${member.name}`}
                  accessibilityRole="button"
                  onPress={() => onArchive(member)}
                  style={styles.archive}>
                  <MaterialSymbol ios="archivebox" android="archive" size={20} color="#8A8B86" />
                </Pressable>
              ) : null}
              <Pressable accessibilityLabel={`Edit ${member.name}`} accessibilityRole="button" onPress={() => onEdit(member)} style={styles.edit}>
                <MaterialSymbol ios="chevron.right" android="chevron_right" size={20} color="#8A8B86" />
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
    gap: 10,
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
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  count: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#3D4F4B',
    backgroundColor: '#EFECE6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  list: {
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#EFECE6',
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E5F3F0',
  },
  initials: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FDE8DC',
  },
  initialsLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
  status: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  online: {
    backgroundColor: '#1F7A6B',
  },
  offline: {
    backgroundColor: '#8A8B86',
  },
  nameRow: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 4,
    minWidth: 0,
  },
  name: {
    fontFamily: stitchFontFamily,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  role: {
    maxWidth: '100%',
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: '#5C534C',
    backgroundColor: '#F5F3EF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  archive: {
    padding: 8,
    borderRadius: 8,
  },
  edit: {
    padding: 8,
    borderRadius: 8,
  },
});
