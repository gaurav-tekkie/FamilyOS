import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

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
  onUpdatePhoto,
  onOpenMember,
}: {
  familyName: string;
  memberCount: number;
  coverUri?: string | null;
  faces?: FamilyFace[];
  onUpdatePhoto?: () => void;
  onOpenMember?: (memberId: string) => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.grid}>
        <Pressable accessibilityRole="button" accessibilityLabel="Update family photo" onPress={onUpdatePhoto ?? (() => undefined)} style={styles.main}>
          {coverUri ? (
            <Image key={coverUri} source={{ uri: coverUri }} style={styles.photo} />
          ) : (
            <View style={styles.emptyPhoto}>
              <Text style={styles.addLabel}>Add photo</Text>
            </View>
          )}
          <View style={styles.camera}>
            <MaterialSymbol ios="camera" android="photo_camera" size={14} color={stitchColors.surfaceContainerLowest} />
          </View>
        </Pressable>
        <View style={styles.side}>
          {faces.slice(0, 2).map((face) => (
            <Pressable
              key={face.id}
              accessibilityRole="button"
              accessibilityLabel={`Open ${face.name}`}
              onPress={() => onOpenMember?.(face.id)}
              style={styles.sidePhoto}>
              {face.uri ? <Image source={{ uri: face.uri }} style={styles.photo} /> : <View style={styles.emptyPhoto}><Text style={styles.initial}>{face.name.slice(0, 1).toUpperCase()}</Text></View>}
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.footer}>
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
          <Text style={styles.familyName}>{familyName}</Text>
        </View>
        <View style={styles.members}>
          <MaterialSymbol ios="shield" android="shield" size={14} color={stitchColors.onSecondaryFixedVariant} />
          <Text style={styles.membersLabel}>
            {memberCount} {memberCount === 1 ? 'Member' : 'Members'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: stitchColors.surfaceContainerLow,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  grid: {
    height: 168,
    flexDirection: 'row',
    gap: 6,
    padding: 6,
  },
  main: {
    flex: 7,
    borderRadius: 8,
    overflow: 'hidden',
  },
  side: {
    flex: 5,
    gap: 6,
  },
  sidePhoto: {
    flex: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  emptyPhoto: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  initial: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  addLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
  },
  initialAvatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(19, 27, 46, 0.55)',
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: stitchColors.surfaceContainerLowest,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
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
    borderColor: stitchColors.surfaceContainerLowest,
    backgroundColor: stitchColors.surfaceContainerHigh,
    marginLeft: -8,
  },
  familyName: {
    flexShrink: 1,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: -0.3,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  members: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.secondaryFixed,
  },
  membersLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
    color: stitchColors.onSecondaryFixedVariant,
  },
});
