import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

const TEAL = '#0B4D47';

export type FamilyFace = {
  id: string;
  name: string;
  uri?: string | null;
};

export function FamilyCollage({
  familyName,
  memberCount,
  coverUri,
  faces = [],
  welcomeName,
  onUpdatePhoto,
  onOpenMember,
  onOpenFamily,
}: {
  familyName: string;
  memberCount: number;
  coverUri?: string | null;
  faces?: FamilyFace[];
  welcomeName?: string;
  onUpdatePhoto?: () => void;
  onOpenMember?: (memberId: string) => void;
  onOpenFamily?: () => void;
}) {
  const greeting = welcomeName?.trim() ? `Welcome, ${welcomeName.trim()}` : 'Welcome';

  return (
    <View style={styles.wrap}>
      <Pressable accessibilityRole="button" accessibilityLabel="Update family photo" onPress={onUpdatePhoto ?? (() => undefined)} style={styles.hero}>
        {coverUri ? <Image key={coverUri} source={{ uri: coverUri }} style={styles.photo} /> : <View style={styles.fallback} />}
        <View style={styles.scrim} />
        <View style={styles.heroCopy}>
          <Text style={styles.welcome}>{greeting}</Text>
          <Text style={styles.tagline}>{"Your family's important information, all in one place."}</Text>
        </View>
        <View style={styles.camera}>
          <MaterialSymbol ios="camera" android="photo_camera" size={14} color="#FFFFFF" />
        </View>
      </Pressable>
      <View style={styles.familyRow}>
        <View style={styles.family}>
          <View style={styles.avatars}>
            {faces.slice(0, 4).map((face) => (
              <Pressable key={face.id} accessibilityRole="button" accessibilityLabel={`Open ${face.name}`} onPress={() => onOpenMember?.(face.id)}>
                {face.uri ? (
                  <Image source={{ uri: face.uri }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.initialAvatar]}>
                    <Text style={styles.initial}>{face.name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${familyName}, ${memberCount} members`} onPress={onOpenFamily} style={styles.familyNamePress}>
            <Text style={styles.familyName} numberOfLines={1}>{familyName}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open family, ${memberCount} members`} onPress={onOpenFamily} style={styles.members}>
          <MaterialSymbol ios="person.2.fill" android="group" size={14} color="#C45C26" />
          <Text style={styles.membersLabel}>
            {memberCount} {memberCount === 1 ? 'Member' : 'Members'}
          </Text>
          <MaterialSymbol ios="chevron.right" android="chevron_right" size={16} color="#C45C26" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  hero: {
    height: 168,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: TEAL,
  },
  photo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  fallback: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: TEAL,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(11, 77, 71, 0.42)',
  },
  heroCopy: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 18,
    paddingBottom: 18,
    gap: 6,
    maxWidth: '78%',
  },
  welcome: {
    fontFamily: stitchFontFamily,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  tagline: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.92)',
  },
  camera: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11, 77, 71, 0.55)',
  },
  familyRow: {
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E7E2D8',
  },
  family: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  avatars: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: '#E5F3F0',
    marginLeft: -8,
  },
  initialAvatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    fontWeight: '700',
    color: TEAL,
  },
  familyNamePress: {
    flexShrink: 1,
    minWidth: 0,
  },
  familyName: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  members: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FDE8DC',
  },
  membersLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
});
