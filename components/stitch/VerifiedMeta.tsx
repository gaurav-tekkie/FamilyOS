import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily, stitchType } from '@/constants/stitch';

type VerifiedMetaProps = {
  size?: 'body' | 'compact';
  ageColor?: string;
  verified?: string | null;
  age?: string | null;
  copied?: boolean;
  helpful?: boolean;
  onCopy?: () => void;
  onHelpful?: () => void;
};

export function VerifiedMeta({
  size = 'body',
  ageColor = stitchColors.onSurface,
  verified = null,
  age = null,
  copied = false,
  helpful = false,
  onCopy,
  onHelpful,
}: VerifiedMetaProps) {
  const compact = size === 'compact';

  return (
    <View style={styles.row}>
      <View style={styles.facts}>
        {verified ? (
          <View style={styles.verified}>
            <MaterialSymbol
              ios="checkmark.seal"
              android="verified"
              size={14}
              color={stitchColors.onTertiaryContainer}
            />
            <Text style={[compact ? styles.compactText : stitchType.bodyMd, styles.verifiedText]}>
              {verified}
            </Text>
          </View>
        ) : null}
        {verified && age ? <Text style={[compact ? styles.compactText : stitchType.bodyMd, styles.bullet]}>•</Text> : null}
        {age ? (
          <Text style={[compact ? styles.compactText : stitchType.bodyMd, { color: ageColor }]}>
            {age}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <MetaIconButton label={copied ? 'Copied' : 'Copy Answer'} ios="doc.on.doc" android="content_copy" active={copied} onPress={onCopy} />
        <MetaIconButton label={helpful ? 'Marked helpful' : 'Helpful'} ios={helpful ? 'hand.thumbsup.fill' : 'hand.thumbsup'} android="thumb_up" active={helpful} onPress={onHelpful} />
      </View>
    </View>
  );
}

function MetaIconButton({
  label,
  ios,
  android,
  active,
  onPress,
}: {
  label: string;
  ios: 'doc.on.doc' | 'hand.thumbsup' | 'hand.thumbsup.fill';
  android: 'content_copy' | 'thumb_up';
  active?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      disabled={!onPress}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, active && styles.iconActive, pressed && styles.iconPressed]}>
      <MaterialSymbol ios={ios} android={android} size={16} color={active ? stitchColors.onTertiaryContainer : stitchColors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  facts: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingRight: 4,
    minWidth: 0,
  },
  verified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  verifiedText: {
    fontFamily: stitchFontFamily,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
  compactText: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '400',
  },
  bullet: {
    color: 'rgba(69, 70, 77, 0.5)',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconButton: {
    padding: 4,
    borderRadius: 6,
  },
  iconActive: {
    backgroundColor: stitchColors.tertiaryFixed,
  },
  iconPressed: {
    backgroundColor: stitchColors.surfaceContainerLow,
  },
});
