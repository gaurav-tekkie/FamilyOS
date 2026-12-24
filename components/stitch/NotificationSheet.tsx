import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { ApiError } from '@/lib/api/client';
import * as notificationApi from '@/lib/notifications/api';
import type { AppNotification } from '@/lib/notifications/api';
import { showAlert } from '@/lib/ui/alert';

type NotificationSheetProps = {
  visible: boolean;
  onClose: () => void;
  onChanged?: (items: AppNotification[]) => void;
};

export function NotificationSheet({ visible, onClose, onChanged }: NotificationSheetProps) {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unread = items.filter((item) => !item.isRead).length;
  const onChangedRef = useRef(onChanged);

  useEffect(() => {
    onChangedRef.current = onChanged;
  }, [onChanged]);

  useEffect(() => {
    if (!visible) return undefined;
    let active = true;
    void notificationApi.listNotifications()
      .then((next) => {
        if (!active) return;
        setItems(next);
        setError(null);
        setLoaded(true);
        onChangedRef.current?.(next);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof ApiError ? cause.message : 'Could not load notifications');
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [visible]);

  async function markRead(item: AppNotification) {
    if (!item.isRead) {
      try {
        const updated = await notificationApi.markNotificationRead(item.id);
        setItems((current) => current.map((note) => (note.id === updated.id ? updated : note)));
        onChanged?.(items.map((note) => (note.id === updated.id ? updated : note)));
      } catch (cause) {
        setError(cause instanceof ApiError ? cause.message : 'Could not update the notification');
        return;
      }
    }
    onClose();
    const entity = item.relatedEntityType?.toLowerCase();
    router.push(entity === 'document' ? '/vault' : '/family');
  }

  async function markAllRead() {
    try {
      await notificationApi.markAllNotificationsRead();
      const next = items.map((note) => ({ ...note, isRead: true }));
      setItems(next);
      onChanged?.(next);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not update the notifications');
    }
  }

  function confirmClearAll() {
    showAlert('Clear all notifications', 'Remove every notification from this list?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear all', style: 'destructive', onPress: () => void clearAll() },
    ]);
  }

  async function clearAll() {
    try {
      await notificationApi.clearAllNotifications();
      setItems([]);
      onChanged?.([]);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not clear the notifications');
    }
  }

  const recent = [...items].sort((left, right) => Date.parse(right.createdAt ?? '') - Date.parse(left.createdAt ?? ''));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={styles.dismiss} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), marginTop: Math.max(insets.top, 12) }]}>
          <View style={styles.header}>
            <View style={styles.heading}>
              <MaterialSymbol ios="bell" android="notifications" size={18} color="#C45C26" />
              <Text style={styles.title} numberOfLines={1}>Notifications</Text>
            </View>
            <View style={styles.headerActions}>
              {unread > 0 ? (
                <Pressable accessibilityRole="button" onPress={() => void markAllRead()}>
                  <Text style={styles.markAll}>Mark as read</Text>
                </Pressable>
              ) : null}
              {items.length > 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear all notifications" onPress={confirmClearAll}>
                  <Text style={styles.markAll}>Clear all</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} hitSlop={10} style={styles.close}>
                <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurfaceVariant} />
              </Pressable>
            </View>
          </View>
          {visible && !loaded ? <ActivityIndicator color={stitchColors.primaryContainer} /> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {loaded && recent.length === 0 ? <Text style={styles.empty}>No new notifications yet</Text> : null}
            {recent.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => void markRead(item)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
                <View style={[styles.icon, item.isRead ? styles.iconMuted : styles.iconNew]}>
                  <MaterialSymbol ios="bell" android="notifications" size={18} color={item.isRead ? '#0B4D47' : '#005236'} />
                </View>
                <View style={styles.copy}>
                  <View style={styles.titleRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
                    {item.isRead ? null : (
                      <View style={styles.badge}>
                        <Text style={styles.badgeLabel}>New</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.detail} numberOfLines={2}>{item.message}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(27, 28, 26, 0.4)',
  },
  dismiss: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    maxHeight: '82%',
    zIndex: 1,
    elevation: 2,
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: stitchColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'nowrap',
    gap: 6,
  },
  heading: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flexShrink: 0,
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    flexWrap: 'nowrap',
    gap: 8,
  },
  markAll: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
  close: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.secondary,
  },
  list: {
    gap: 10,
    paddingBottom: 8,
  },
  empty: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: stitchColors.onSurfaceVariant,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
  },
  cardPressed: {
    backgroundColor: '#F5F3EF',
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconMuted: {
    backgroundColor: '#E5F3F0',
  },
  iconNew: {
    backgroundColor: 'rgba(78, 222, 163, 0.4)',
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#E5F3F0',
  },
  badgeLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    color: '#005236',
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
});
