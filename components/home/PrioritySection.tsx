import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';

export type PriorityTone = 'alert' | 'muted' | 'new';

export type PriorityItem = {
  id: string;
  title: string;
  detail: string;
  badges: string[];
  tone: PriorityTone;
  icon: { ios: SFSymbol; android: AndroidSymbol };
  onPress?: () => void;
};

type PrioritySectionProps = {
  title: string;
  icon: { ios: SFSymbol; android: AndroidSymbol };
  aside?: string;
  onAside?: () => void;
  items: PriorityItem[];
  empty: string;
};

export function PrioritySection({ title, icon, aside, onAside, items, empty }: PrioritySectionProps) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol ios={icon.ios} android={icon.android} size={18} color={stitchColors.secondary} />
          <Text style={styles.headingLabel}>{title}</Text>
        </View>
        {aside ? (
          onAside ? (
            <Pressable accessibilityRole="button" onPress={onAside} style={({ pressed }) => pressed && styles.pressedAside}>
              <Text style={styles.aside}>{aside}</Text>
            </Pressable>
          ) : (
            <Text style={styles.aside}>{aside}</Text>
          )
        ) : null}
      </View>
      {items.length === 0 ? <Text style={styles.empty}>{empty}</Text> : null}
      <View style={styles.grid}>
        {items.map((item) => (
          <Wide key={item.id} item={item} />
        ))}
      </View>
    </View>
  );
}

function Wide({ item }: { item: PriorityItem }) {
  return (
    <Pressable accessibilityRole="button" disabled={!item.onPress} onPress={item.onPress} style={({ pressed }) => [styles.wide, pressed && item.onPress && styles.pressed]}>
      <View style={styles.wideCopy}>
        <View style={[styles.iconLg, item.tone === 'alert' ? styles.iconError : item.tone === 'new' ? styles.iconNew : styles.iconMuted]}>
          <MaterialSymbol
            ios={item.icon.ios}
            android={item.icon.android}
            size={20}
            color={item.tone === 'alert' ? stitchColors.onErrorContainer : item.tone === 'new' ? stitchColors.onTertiaryFixedVariant : stitchColors.secondary}
          />
        </View>
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            {item.badges[0] ? (
              <View style={[styles.urgent, item.tone !== 'alert' && styles.badgeMuted]}>
                {item.tone === 'alert' ? (
                  <MaterialSymbol ios="exclamationmark.triangle" android="warning" size={11} color={stitchColors.onErrorContainer} />
                ) : null}
                <Text style={[styles.urgentLabel, item.tone !== 'alert' && styles.badgeMutedLabel]}>{item.badges[0]}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.detail} numberOfLines={1}>{item.detail}</Text>
        </View>
      </View>
      <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color={stitchColors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  headingLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  aside: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  pressedAside: {
    opacity: 0.7,
  },
  empty: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  grid: {
    gap: 10,
  },
  wide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
  },
  wideCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  pair: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    minWidth: 0,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
    justifyContent: 'space-between',
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 4,
  },
  tileBottom: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
  },
  iconLg: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSm: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconError: {
    backgroundColor: stitchColors.errorContainer,
  },
  iconAlert: {
    backgroundColor: 'rgba(255, 218, 210, 0.4)',
  },
  iconMuted: {
    backgroundColor: stitchColors.surfaceContainer,
  },
  iconNew: {
    backgroundColor: 'rgba(78, 222, 163, 0.4)',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  title: {
    flex: 1,
    flexShrink: 1,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '400',
    color: stitchColors.onSurfaceVariant,
  },
  urgent: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.errorContainer,
  },
  badgeMuted: {
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  badgeMutedLabel: {
    color: stitchColors.onSurfaceVariant,
  },
  urgentLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    color: stitchColors.onErrorContainer,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  count: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
  },
  countAlert: {
    backgroundColor: stitchColors.secondaryContainer,
    color: stitchColors.onSecondaryContainer,
  },
  countMuted: {
    backgroundColor: stitchColors.surfaceContainerHigh,
    color: stitchColors.onSurfaceVariant,
    fontWeight: '600',
  },
  countNew: {
    backgroundColor: stitchColors.onTertiaryContainer,
    color: stitchColors.onTertiary,
  },
  pressed: {
    backgroundColor: stitchColors.surfaceContainerLow,
    transform: [{ scale: 0.99 }],
  },
});
