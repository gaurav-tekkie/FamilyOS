import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountMenu, accountInitials } from '@/components/stitch/AccountMenu';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { useAuth } from '@/lib/auth/session';
import { useProfilePhoto } from '@/lib/auth/use-profile-photo';

export function StitchHeader({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [accountOpen, setAccountOpen] = useState(false);
  const accountName = user?.fullName?.trim() || 'Your account';
  const photoUri = useProfilePhoto(user);

  return (
    <View style={[styles.safe, { paddingTop: insets.top }]}>
    <View style={styles.bar}>
      <View style={styles.brand}>
        <Image
          accessibilityLabel="Family OS"
          source={require('@/assets/images/icon.png')}
          resizeMode="cover"
          style={styles.logo}
        />
        <View style={styles.titles}>
          <Text numberOfLines={1} style={styles.brandName}>Family OS</Text>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{title}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityLabel={`Account menu for ${accountName}`}
          accessibilityRole="button"
          onPress={() => setAccountOpen(true)}>
          <View style={styles.avatarRing}>
            {photoUri ? (
              <Image accessibilityLabel={`${accountName} photo`} source={{ uri: photoUri }} style={styles.avatar} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.initials}>{accountInitials(accountName)}</Text>
              </View>
            )}
          </View>
        </Pressable>
      </View>
      <AccountMenu visible={accountOpen} onClose={() => setAccountOpen(false)} />
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    backgroundColor: stitchColors.surface,
  },
  bar: {
    height: 72,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: stitchColors.surface,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  brand: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    paddingRight: 8,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 8,
    flexShrink: 0,
  },
  titles: {
    flex: 1,
    minWidth: 0,
  },
  brandName: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 18,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarRing: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: stitchColors.onTertiaryContainer,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
  },
  initials: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    fontWeight: '700',
    color: stitchColors.onSecondaryFixed,
  },
});
