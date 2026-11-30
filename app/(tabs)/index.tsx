import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionRequired } from '@/components/home/ActionRequired';
import { FamilyCollage } from '@/components/home/FamilyCollage';
import { FamilyEssentials } from '@/components/home/FamilyEssentials';
import { Notifications } from '@/components/home/Notifications';
import { QuickAddBar } from '@/components/home/QuickAddBar';
import { QuickAddSheet } from '@/components/home/QuickAddSheet';
import { ReadinessCard } from '@/components/home/ReadinessCard';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { ApiError } from '@/lib/api/client';
import * as dashboardApi from '@/lib/dashboard/api';
import type { DashboardSummary, HomeDashboard, RecentDocument, UpcomingTask } from '@/lib/dashboard/types';
import * as familyApi from '@/lib/family/api';
import { sortMembers } from '@/lib/family/member-form';
import type { FamilyMemberRecord } from '@/lib/family/types';
import { familyPhotoUri, memberPhotoUri, pickPhoto, uploadFamilyPhoto } from '@/lib/family/photos';
import { useTabScroll } from '@/lib/navigation/tab-scroll';
import { vaultGroupIdForAsset, vaultGroupIdForDocument } from '@/lib/vault/groups';
import * as notificationApi from '@/lib/notifications/api';
import type { AppNotification } from '@/lib/notifications/api';

export default function HomeScreen() {
  useFonts({
    PlusJakartaSans: require('@/assets/fonts/PlusJakartaSans.ttf'),
  });

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [missingFamily, setMissingFamily] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [tasks, setTasks] = useState<UpcomingTask[]>([]);
  const [documents, setDocuments] = useState<RecentDocument[]>([]);
  const [notes, setNotes] = useState<AppNotification[]>([]);
  const [members, setMembers] = useState<FamilyMemberRecord[]>([]);
  const [faces, setFaces] = useState<{ id: string; name: string; uri: string | null }[]>([]);
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const requestId = useRef(0);
  const hasContent = useRef(false);
  const { ref: scrollRef, onScroll } = useTabScroll('index');

  const load = useCallback(async () => {
    const request = ++requestId.current;
    if (!hasContent.current) setLoading(true);
    setError(null);
    try {
      const [nextHome, nextNotes, people] = await Promise.all([
        dashboardApi.home(),
        notificationApi.listNotifications(),
        familyApi.listMembers(true),
      ]);
      if (request !== requestId.current) return;
      applyHome(nextHome, setSummary, setTasks, setDocuments);
      setNotes(nextNotes);
      const sorted = sortMembers(people);
      setMembers(sorted);
      setMissingFamily(false);
      hasContent.current = true;
      setLoading(false);
      const [nextFaces, cover] = await Promise.all([
        Promise.all(sorted.slice(0, 4).map(async (member) => ({
          id: member.id,
          name: member.fullName,
          uri: await memberPhotoUri(member).catch(() => null),
        }))),
        familyPhotoUri().catch(() => null),
      ]);
      if (request !== requestId.current) return;
      setFaces(nextFaces);
      setCoverUri((current) => cover ?? (current?.startsWith('data:') ? current : null));
    } catch (cause) {
      if (request !== requestId.current) return;
      if (cause instanceof ApiError && cause.status === 404) {
        hasContent.current = false;
        setMissingFamily(true);
        setSummary(null);
        setMembers([]);
        setFaces([]);
        setCoverUri(null);
      } else if (!hasContent.current) {
        setError(cause instanceof ApiError ? cause.message : 'Could not load the dashboard');
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(useCallback(() => {
    if (!hasContent.current) return;
    void load();
  }, [load]));

  async function updateFamilyPhoto() {
    setError(null);
    try {
      const photo = await pickPhoto();
      if (!photo) return;
      const previewUri = await uploadFamilyPhoto(photo);
      setCoverUri(previewUri);
      const saved = await familyPhotoUri().catch(() => null);
      if (saved) setCoverUri(saved);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : cause instanceof Error && cause.message ? cause.message : 'Could not update the family photo');
    }
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <StitchHeader title="Home" />
      </SafeAreaView>
      <ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator color={stitchColors.primaryContainer} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {missingFamily ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/family')} style={styles.setup}>
            <Text style={styles.setupTitle}>Set up your family</Text>
            <Text style={styles.setupDetail}>The dashboard fills in after the household exists.</Text>
          </Pressable>
        ) : null}
        {summary ? (
          <>
        <View style={styles.inset}>
          <FamilyCollage
            familyName={summary.family.familyName}
            memberCount={summary.memberCount}
            coverUri={coverUri}
            faces={faces.length ? faces : members.slice(0, 4).map((member) => ({ id: member.id, name: member.fullName, uri: null }))}
            onUpdatePhoto={() => void updateFamilyPhoto()}
          />
        </View>
        <View style={styles.inset}>
          <ReadinessCard pending={summary.pendingActions} score={summary.overallScore} />
        </View>
        <View style={styles.inset}>
          <QuickAddBar onPress={() => setQuickAddOpen(true)} />
        </View>
        <View style={styles.inset}>
          <ActionRequired tasks={tasks} />
        </View>
        <View style={styles.inset}>
          <Notifications
            items={notes}
            onRead={(item) => {
              if (item.isRead) return;
              void notificationApi.markNotificationRead(item.id).then((updated) => {
                setNotes((current) => current.map((note) => (note.id === updated.id ? updated : note)));
              }).catch((cause: unknown) => {
                setError(cause instanceof ApiError ? cause.message : 'Could not update the notification');
              });
            }}
            onReadAll={() => {
              void notificationApi.markAllNotificationsRead().then(() => {
                setNotes((current) => current.map((note) => ({ ...note, isRead: true })));
              }).catch((cause: unknown) => {
                setError(cause instanceof ApiError ? cause.message : 'Could not update the notifications');
              });
            }}
          />
        </View>
        <View style={styles.inset}>
          <FamilyEssentials documents={documents} />
        </View>
          </>
        ) : null}
      </ScrollView>
      <QuickAddSheet
        visible={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onChoose={(target) => {
          setQuickAddOpen(false);
          if (target === 'family' || target === 'legacy') {
            router.push(target === 'family' ? '/family' : '/legacy');
            return;
          }
          router.push({
            pathname: '/vault-category',
            params: {
              id: target.kind === 'asset' ? vaultGroupIdForAsset(target.assetType) : vaultGroupIdForDocument(target.documentType),
              choice: target.id,
            },
          });
        }}
      />
    </View>
  );
}

function applyHome(
  nextHome: HomeDashboard,
  setSummary: (summary: DashboardSummary) => void,
  setTasks: (tasks: UpcomingTask[]) => void,
  setDocuments: (documents: RecentDocument[]) => void,
) {
  setSummary(nextHome.summary);
  setTasks(nextHome.tasks);
  setDocuments(nextHome.documents);
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: stitchColors.surface,
  },
  header: {
    backgroundColor: stitchColors.surface,
    zIndex: 2,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: 16,
    paddingBottom: 32,
    gap: 24,
  },
  inset: {
    paddingHorizontal: 20,
  },
  error: {
    marginHorizontal: 20,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    color: stitchColors.error,
  },
  setup: {
    marginHorizontal: 20,
    gap: 6,
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  setupTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  setupDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: stitchColors.onSurfaceVariant,
  },
});
