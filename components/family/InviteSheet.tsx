import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

type InviteSheetProps = {
  visible: boolean;
  familyName: string;
  joinUrl: string | null;
  expiresAt: string | null;
  error?: string | null;
  cancelling?: boolean;
  onCancel?: () => void;
  onClose: () => void;
};

export function InviteSheet({ visible, familyName, joinUrl, expiresAt, error, cancelling, onCancel, onClose }: InviteSheetProps) {
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);
  const inviteMessage = joinUrl ? familyInviteMessage(familyName, joinUrl) : '';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.handle} />
            <View style={styles.headerRow}>
              <View style={styles.headerText}>
                <View style={styles.titleRow}>
                  <MaterialSymbol ios="link" android="link" size={20} color={stitchColors.secondary} />
                  <Text style={styles.title}>Share Family Invite Link</Text>
                </View>
                <Text style={styles.subtitle}>Invite a member or trusted executor to join {familyName}</Text>
              </View>
              <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={styles.close}>
                <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurfaceVariant} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.qrCard}>
              <InviteMark />
              <View style={styles.scanRow}>
                <MaterialSymbol ios="qrcode" android="qr_code_scanner" size={16} color={stitchColors.secondary} />
                <Text style={styles.scanLabel}>Scan to join Family circle</Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="link"
              disabled={!joinUrl}
              onPress={() => {
                if (!joinUrl) return;
                const whatsapp = `https://api.whatsapp.com/send?text=${encodeURIComponent(inviteMessage)}`;
                Linking.openURL(whatsapp).catch(() => {});
              }}
              style={({ pressed }) => [styles.whatsapp, pressed && styles.pressed]}>
              <MaterialSymbol ios="message" android="chat" size={20} color="#FFFFFF" />
              <Text style={styles.whatsappLabel}>Share via WhatsApp</Text>
            </Pressable>
            <View style={styles.linkBox}>
              <MaterialSymbol ios="link" android="link" size={18} color={stitchColors.outline} />
              <Text style={styles.link} numberOfLines={1}>
                {joinUrl ? joinUrl.replace(/^https?:\/\//, '') : 'Creating invite link...'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (!joinUrl) return;
                  const clipboard = (globalThis as { navigator?: { clipboard?: { writeText: (value: string) => Promise<void> } } }).navigator
                    ?.clipboard;
                  if (clipboard) {
                    void clipboard.writeText(joinUrl);
                  } else {
                    void Share.share({ message: joinUrl });
                  }
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                style={styles.copy}>
                <MaterialSymbol ios="doc.on.doc" android="content_copy" size={16} color={stitchColors.onSurface} />
                <Text style={styles.copyLabel}>{copied ? 'Copied!' : 'Copy'}</Text>
              </Pressable>
            </View>
            <View style={styles.shareRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (!joinUrl) return;
                  Share.share({ title: `${familyName} invite`, url: joinUrl, message: inviteMessage }).catch(() => {});
                }}
                style={styles.shareButton}>
                <MaterialSymbol ios="square.and.arrow.up" android="share" size={18} color={stitchColors.onSurfaceVariant} />
                <Text style={styles.shareLabel}>System Share</Text>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                onPress={() => {
                  if (!joinUrl) return;
                  const mail = `mailto:?subject=${encodeURIComponent(`Join ${familyName}`)}&body=${encodeURIComponent(inviteMessage)}`;
                  Linking.openURL(mail).catch(() => {});
                }}
                style={styles.shareButton}>
                <MaterialSymbol ios="envelope" android="mail" size={18} color={stitchColors.onSurfaceVariant} />
                <Text style={styles.shareLabel}>Send Email</Text>
              </Pressable>
            </View>
            <View style={styles.role}>
              <MaterialSymbol ios="lock.shield" android="admin_panel_settings" size={20} color={stitchColors.secondary} />
              <View style={styles.roleCopy}>
                <View style={styles.roleTop}>
                  <Text style={styles.roleTitle}>Invited Role: Family Member</Text>
                  <View style={styles.lockPill}>
                    <MaterialSymbol ios="lock" android="lock" size={13} color="#FFFFFF" />
                    <Text style={styles.lockLabel}>Confidential Vault Excluded</Text>
                  </View>
                </View>
                <Text style={styles.roleDetail}>
                  Recipients join with standard vault access. You can restrict or elevate permissions anytime from the
                  directory.
                </Text>
                <View style={styles.secureRow}>
                  <MaterialSymbol ios="lock.shield" android="security" size={14} color={stitchColors.secondary} />
                  <Text style={styles.secure}>
                    🔒 Confidential instructions & private legacy vaults remain restricted.
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.expiry}>
              <MaterialSymbol ios="clock" android="schedule" size={14} color={stitchColors.outline} />
              <Text style={styles.expiryLabel}>
                {error ?? (expiresAt ? `Expires ${new Date(expiresAt).toLocaleDateString()}` : 'Preparing a 7-day invite link')}
              </Text>
            </View>
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            {onCancel && joinUrl ? (
              <Pressable accessibilityRole="button" disabled={cancelling} onPress={onCancel} style={styles.cancel}>
                <Text style={styles.cancelLabel}>{cancelling ? 'Cancelling...' : 'Cancel Invite'}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.done}>
              <Text style={styles.doneLabel}>Done</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function familyInviteMessage(familyName: string, joinUrl: string): string {
  const name = familyName.trim() || 'your family';
  const endsWithFamily = /\bfamily$/i.test(name);
  return endsWithFamily
    ? `You've been invited to join ${name}'s on FamilyOS: ${joinUrl}`
    : `You've been invited to join ${name}'s family on FamilyOS: ${joinUrl}`;
}

function InviteMark() {
  return (
    <View style={styles.markFrame}>
      <View style={styles.mark}>
        <Finder style={{ top: 16, left: 16 }} />
        <Finder style={{ top: 16, right: 16 }} />
        <Finder style={{ bottom: 16, left: 16 }} />
        <View style={styles.crest}>
          <MaterialSymbol ios="heart.text.square" android="shield_with_heart" size={18} color={stitchColors.secondary} />
        </View>
      </View>
    </View>
  );
}

function Finder({ style }: { style: object }) {
  return (
    <View style={[styles.finder, style]}>
      <View style={styles.finderInner}>
        <View style={styles.finderCore} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  header: {
    alignItems: 'center',
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: stitchColors.surfaceContainerHighest,
  },
  handle: {
    width: 40,
    height: 6,
    borderRadius: 999,
    backgroundColor: stitchColors.outlineVariant,
    marginBottom: 8,
  },
  headerRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerText: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  subtitle: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 16,
  },
  qrCard: {
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainerHighest,
  },
  markFrame: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainerHighest,
  },
  mark: {
    width: 160,
    height: 160,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  finder: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 4,
    backgroundColor: stitchColors.onSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finderInner: {
    width: 24,
    height: 24,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  finderCore: {
    width: 12,
    height: 12,
    borderRadius: 1,
    backgroundColor: stitchColors.secondary,
  },
  crest: {
    position: 'absolute',
    top: 62,
    left: 62,
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
    borderWidth: 1.5,
    borderColor: stitchColors.surfaceContainerHighest,
  },
  scanRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scanLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  whatsapp: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#25D366',
  },
  whatsappLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  linkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainerHighest,
  },
  link: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurface,
  },
  copy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainerHighest,
  },
  copyLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  shareRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shareButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainer,
  },
  shareLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
  role: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 218, 210, 0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255, 218, 210, 0.5)',
  },
  roleCopy: {
    flex: 1,
  },
  roleTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  roleTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.onSecondaryFixedVariant,
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.secondary,
  },
  lockLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  roleDetail: {
    marginTop: 4,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSecondaryFixedVariant,
  },
  secureRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 218, 210, 0.5)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secure: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.secondary,
  },
  expiry: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  expiryLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    color: stitchColors.outline,
  },
  footer: {
    gap: 8,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: stitchColors.surfaceContainerHighest,
  },
  cancel: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  done: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: stitchColors.surfaceContainer,
  },
  doneLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
  },
});
