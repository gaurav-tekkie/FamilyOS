import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import { saveRecipients, recipientCatalog, type RecipientCatalog } from '@/lib/legacy/api';

export default function LegacyRecipientsScreen() {
  const params = useLocalSearchParams<{ subjectType?: string; subjectId?: string; clear?: string }>();
  const subjectType = params.subjectType === 'ASSET' || params.subjectType === 'CONFIDENTIAL' ? params.subjectType : 'DOCUMENT';
  const subjectId = typeof params.subjectId === 'string' ? params.subjectId : '';
  const clear = params.clear === '1';
  const [catalog, setCatalog] = useState<RecipientCatalog | null>(null);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const next = await recipientCatalog();
    setCatalog(next);
    setSelected((current) => {
      if (current) return current;
      if (clear) return [];
      const item = next.items.find((row) => row.subjectType === subjectType && row.subjectId === subjectId);
      return item?.recipients.map((recipient) => recipient.memberId) ?? [];
    });
  }, [clear, subjectId, subjectType]);

  useFocusEffect(useCallback(() => {
    void load().catch((cause) => setError(authErrorMessage(cause, 'Could not load recipients')));
  }, [load]));

  const item = catalog?.items.find((row) => row.subjectType === subjectType && row.subjectId === subjectId);
  const chosen = selected ?? [];

  function toggle(memberId: string) {
    setSelected((current) => {
      const list = current ?? [];
      return list.includes(memberId) ? list.filter((id) => id !== memberId) : [...list, memberId];
    });
  }

  async function save() {
    if (password.trim() === '') {
      setError('Enter your password to save recipients.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveRecipients({ subjectType, subjectId, memberIds: chosen, password });
      router.back();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save recipients'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => router.back()} style={styles.back}>
          <MaterialSymbol ios="chevron.left" android="arrow_back" size={22} color={stitchColors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Choose Recipients</Text>
      </SafeAreaView>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.heading}>{item?.title ?? 'Choose Recipients'}</Text>
        <Text style={styles.support}>These people can access this item only after your Legacy plan is verified.</Text>
        <Text style={styles.support}>Choosing recipients does not share this item now.</Text>
        {!catalog ? <ActivityIndicator color={stitchColors.primaryContainer} /> : null}
        {catalog?.people.map((person) => {
          const on = chosen.includes(person.memberId);
          return (
            <Pressable
              key={person.memberId}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !person.eligible }}
              accessibilityLabel={`${person.name}, ${person.relationship}`}
              disabled={!person.eligible}
              onPress={() => toggle(person.memberId)}
              style={[styles.person, !person.eligible && styles.unavailable]}>
              <View style={styles.personCopy}>
                <Text style={styles.name}>{person.name}</Text>
                <Text style={styles.relationship}>{person.eligible ? person.relationship : person.unavailableReason}</Text>
              </View>
              <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.check}>✓</Text> : null}</View>
            </Pressable>
          );
        })}
        <Text style={styles.label}>Password</Text>
        <TextInput
          accessibilityLabel="Password to save recipients"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={stitchColors.onSurfaceVariant}
          style={styles.input}
        />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Save recipients" disabled={busy} onPress={() => void save()} style={styles.save}>
          <Text style={styles.saveLabel}>{busy ? 'Saving...' : 'Save recipients'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => router.back()}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: stitchFontFamily, fontSize: 18, fontWeight: '700', color: stitchColors.onSurface },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  heading: { fontFamily: stitchFontFamily, fontSize: 22, fontWeight: '700', color: stitchColors.onSurface },
  support: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: stitchColors.onSurfaceVariant },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  unavailable: { opacity: 0.55 },
  personCopy: { flex: 1, gap: 2 },
  name: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.onSurface },
  relationship: { fontFamily: stitchFontFamily, fontSize: 13, color: stitchColors.onSurfaceVariant },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: stitchColors.outline, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: stitchColors.primaryContainer, borderColor: stitchColors.primaryContainer },
  check: { color: stitchColors.onPrimary, fontWeight: '700' },
  label: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '600', color: stitchColors.onSurfaceVariant },
  input: { borderRadius: 12, backgroundColor: stitchColors.surfaceContainerLow, paddingHorizontal: 14, paddingVertical: 12, fontFamily: stitchFontFamily, fontSize: 16, color: stitchColors.onSurface },
  error: { fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.error },
  save: { borderRadius: 999, backgroundColor: stitchColors.primaryContainer, alignItems: 'center', paddingVertical: 14 },
  saveLabel: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.onPrimary },
  cancel: { textAlign: 'center', fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.secondary },
});
