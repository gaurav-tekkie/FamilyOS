import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

type ScreenNoticeProps = {
  message: string;
  onDismiss: () => void;
  bottom?: number;
  safe?: boolean;
};

export function ScreenNotice({ message, onDismiss, bottom = 24, safe = false }: ScreenNoticeProps) {
  const dismiss = useRef(onDismiss);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);
  useEffect(() => {
    const timeout = setTimeout(() => dismiss.current(), 8000);
    return () => clearTimeout(timeout);
  }, [message]);

  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.notice, { bottom: bottom + (safe ? insets.bottom : 0) }]}>
      <Text style={styles.message}>{message}</Text>
      <Pressable accessibilityLabel="Dismiss" accessibilityRole="button" hitSlop={8} onPress={onDismiss}>
        <MaterialSymbol ios="xmark" android="close" size={16} color={stitchColors.error} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 8,
    elevation: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchColors.error,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
  },
  message: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: stitchColors.error,
  },
});
