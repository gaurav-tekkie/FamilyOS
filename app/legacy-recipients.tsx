import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { FlowHeader, goBackOr } from '@/components/stitch/FlowHeader';
import { flow } from '@/constants/flow';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import { saveRecipients, recipientCatalog, type RecipientCatalog } from '@/lib/legacy/api';
import { readRecipientDraft, writeRecipientDraft } from '@/lib/legacy/recipient-draft';

export default function LegacyRecipientsScreen() {
  const params = useLocalSearchParams<{ subjectType?: string; subjectId?: string; clear?: string; draft?: string }>();
  const subjectType = params.subjectType === 'ASSET' || params.subjectType === 'CONFIDENTIAL' ? params.subjectType : 'DOCUMENT';
  const subjectId = typeof params.subjectId === 'string' ? params.subjectId : '';
  const clear = params.clear === '1';
  const draft = params.draft === '1';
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
      const savedDraft = draft ? readRecipientDraft(subjectType, subjectId) : null;
      if (savedDraft) return savedDraft;
      const item = next.items.find((row) => row.subjectType === subjectType && row.subjectId === subjectId);
      return item?.recipients.map((recipient) => recipient.memberId) ?? [];
    });
  }, [clear, draft, subjectId, subjectType]);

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

  function keepDraft() {
    writeRecipientDraft(subjectType, subjectId, chosen);
    goBackOr('/legacy-setup');
  }

  async function save() {
    if (draft) {
      keepDraft();
      return;
    }
    if (password.trim() === '') {
      setError('Enter your password to save recipients.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveRecipients({ subjectType, subjectId, memberIds: chosen, password });
      goBackOr('/legacy-review');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save recipients'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/legacy-review" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.heading}>{item?.title ?? 'Choose Recipients'}</Text>
        <Text style={styles.support}>These people can access this item only after your Legacy plan is verified.</Text>
        <Text style={styles.support}>{draft ? 'This choice stays on this screen until you confirm every item with one password.' : 'Choosing recipients does not share this item now.'}</Text>
        {!catalog ? <ActivityIndicator color={flow.teal} /> : null}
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
        {draft ? null : (
          <>
            <Text style={styles.label}>Password</Text>
            <TextInput
              accessibilityLabel="Password to save recipients"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={flow.muted}
              style={styles.input}
            />
          </>
        )}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={draft ? 'Save selection' : 'Save recipients'} disabled={busy} onPress={() => void save()} style={styles.save}>
          <Text style={styles.saveLabel}>{busy ? 'Saving...' : draft ? 'Save selection' : 'Save recipients'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => goBackOr('/legacy-review')}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: flow.cream },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  heading: { fontFamily: stitchFontFamily, fontSize: 30, lineHeight: 36, fontWeight: '700', color: flow.ink },
  support: { fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22, color: flow.muted },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: flow.card, borderWidth: 1, borderColor: flow.border },
  unavailable: { opacity: 0.55 },
  personCopy: { flex: 1, gap: 2 },
  name: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  relationship: { fontFamily: stitchFontFamily, fontSize: 13, color: flow.muted },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: flow.border, alignItems: 'center', justifyContent: 'center', backgroundColor: flow.card },
  boxOn: { backgroundColor: flow.teal, borderColor: flow.teal },
  check: { color: '#FFFFFF', fontWeight: '700' },
  label: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: flow.muted },
  input: { borderRadius: 14, borderWidth: 1, borderColor: flow.border, backgroundColor: flow.card, paddingHorizontal: 14, paddingVertical: 12, fontFamily: stitchFontFamily, fontSize: 16, color: flow.ink },
  error: { fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.error },
  save: { borderRadius: 14, backgroundColor: flow.teal, alignItems: 'center', minHeight: 48, justifyContent: 'center', paddingVertical: 14 },
  saveLabel: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  cancel: { textAlign: 'center', fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: flow.teal },
});
