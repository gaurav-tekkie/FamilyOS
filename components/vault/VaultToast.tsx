import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

type VaultToastProps = {
  message: string;
  onUndo?: () => void;
  onDismiss: () => void;
};

export function VaultToast({ message, onUndo, onDismiss }: VaultToastProps) {
  const insets = useSafeAreaInsets();
  const bottomInset = Platform.OS === 'android' ? Math.max(insets.bottom, 48) : insets.bottom;

  return (
    <View accessibilityRole="alert" style={[styles.toast, { bottom: 16 + bottomInset }]}>
      <View style={styles.copy}>
        <View style={styles.icon}>
          <MaterialSymbol ios="archivebox" android="archive" size={17} color={stitchColors.tertiaryFixed} />
        </View>
        <Text style={styles.message} numberOfLines={1}>
          {message}
        </Text>
      </View>
      <View style={styles.actions}>
        {onUndo ? (
          <Pressable accessibilityRole="button" onPress={onUndo}>
            <Text style={styles.undo}>Undo</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityLabel="Dismiss" accessibilityRole="button" onPress={onDismiss}>
          <MaterialSymbol ios="xmark" android="close" size={16} color={stitchColors.onSurfaceVariant} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.primaryContainer,
    borderWidth: 1,
    borderColor: 'rgba(251, 249, 245, 0.1)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(251, 249, 245, 0.1)',
  },
  message: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: stitchColors.onPrimary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  undo: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.tertiaryFixed,
  },
});
