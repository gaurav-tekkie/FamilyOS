import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { ApiError } from '@/lib/api/client';
import { canDissolveFamily, dissolveFamily, leaveFamily, leaveImpact, restorationExpiry, transferOwnership, type LeaveImpact } from '@/lib/family/leave';

type Step = 'menu' | 'intro' | 'confirm' | 'owner' | 'owner-warning' | 'dissolve' | 'guardian' | 'blocked' | 'transferred' | 'done';

export default function LeaveFamilyScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ intent?: string | string[] }>();
  const intent = Array.isArray(params.intent) ? params.intent[0] : params.intent;
  const opened = useRef(false);
  const [impact, setImpact] = useState<LeaveImpact | null>(null);
  const [step, setStep] = useState<Step>('menu');
  const [confirmation, setConfirmation] = useState('');
  const [transferredTo, setTransferredTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const next = await leaveImpact();
      setImpact(next);
      if (opened.current) return;
      opened.current = true;
      setConfirmation('');
      if (next.requiresGuardian && intent !== 'transfer') setStep('guardian');
      else if (intent === 'transfer' && next.role === 'OWNER') setStep('owner');
      else setStep('menu');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not review this family.');
    } finally {
      setLoading(false);
    }
  }, [intent]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function confirmLeave() {
    if (confirmation !== 'LEAVE' || busy) return;
    setBusy(true);
    setError(null);
    try {
      await leaveFamily();
      setStep('done');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not leave this family.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmTransfer(member: LeaveImpact['eligibleOwners'][number]) {
    if (!member.hasAccount || !member.userId) {
      setError(`${member.fullName} must sign up with their phone number before becoming the owner.`);
      return;
    }
    const userId = member.userId;
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await transferOwnership({ userId, memberId: impact?.eligibleOwners.find((member) => member.userId === userId)?.memberId ?? null });
      const chosen = impact?.eligibleOwners.find((member) => member.userId === userId);
      setTransferredTo(chosen?.fullName ?? 'the selected member');
      const next = await leaveImpact();
      setImpact(next);
      setStep('transferred');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not transfer ownership.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDissolve() {
    if (confirmation !== 'DISSOLVE' || busy) return;
    setBusy(true);
    setError(null);
    try {
      await dissolveFamily();
      setStep('done');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not dissolve this family.');
    } finally {
      setBusy(false);
    }
  }

  const title = step === 'dissolve' ? 'Dissolve family' : step === 'owner' || step === 'transferred' ? 'Transfer ownership' : step === 'menu' ? 'Family management' : 'Leave Family';

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Back" accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <MaterialSymbol ios="chevron.left" android="chevron_left" size={22} color={stitchColors.onSurface} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      </View>
      {loading && !impact ? (
        <ActivityIndicator color={stitchColors.primaryContainer} style={styles.spinner} />
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]} keyboardShouldPersistTaps="handled">
          {step === 'guardian' ? (
            <GuardianBlock reason={impact?.blockedReason} onFamily={() => router.push('/family')} />
          ) : null}
          {step === 'menu' && impact ? (
            <MenuBlock
              impact={impact}
              onTransfer={() => { setError(null); setStep('owner'); }}
              onLeave={() => {
                setError(null);
                if (impact.requiresGuardian) setStep('guardian');
                else if (impact.role === 'OWNER') setStep('owner-warning');
                else if (impact.canLeave) setStep('intro');
                else setStep('blocked');
              }}
              onDissolve={() => { setConfirmation(''); setError(null); setStep('dissolve'); }}
            />
          ) : null}
          {step === 'owner' && impact ? (
            <OwnerBlock
              impact={impact}
              busy={busy}
              error={error}
              onTransfer={(member) => void confirmTransfer(member)}
              onDissolve={() => { setConfirmation(''); setError(null); setStep('dissolve'); }}
              onBack={() => { setError(null); setStep('menu'); }}
            />
          ) : null}
          {step === 'transferred' ? (
            <View style={styles.card}>
              <Text style={styles.message}>Ownership transferred to {transferredTo}.</Text>
              <Text style={styles.body}>You remain a member of this family. The new owner can manage the household, and you can leave later if you choose.</Text>
              <Primary label="Done" onPress={() => router.back()} />
            </View>
          ) : null}
          {step === 'dissolve' ? (
            <DissolveBlock
              confirmation={confirmation}
              busy={busy}
              error={error}
              onChange={setConfirmation}
              onBack={() => { setConfirmation(''); setError(null); setStep('menu'); }}
              onConfirm={() => void confirmDissolve()}
            />
          ) : null}
          {step === 'blocked' && impact ? (
            <BlockedBlock
              impact={impact}
              onTransfer={() => { setError(null); setStep('owner'); }}
              onDissolve={() => { setConfirmation(''); setError(null); setStep('dissolve'); }}
              onBack={() => setStep('menu')}
            />
          ) : null}
          {step === 'owner-warning' ? (
            <OwnerWarning onTransfer={() => { setError(null); setStep('owner'); }} />
          ) : null}
          {step === 'intro' && impact ? (
            <LeaveGuide impact={impact} onLeave={() => { setConfirmation(''); setError(null); setStep('confirm'); }} />
          ) : null}
          {step === 'confirm' && impact ? (
            <ConfirmBlock
              confirmation={confirmation}
              restoreUntil={impact.restoreUntil}
              busy={busy}
              error={error}
              onChange={setConfirmation}
              onConfirm={() => void confirmLeave()}
            />
          ) : null}
          {step === 'done' ? (
            <View style={styles.card}>
              <Text style={styles.message}>You have successfully created your own family.</Text>
              <Text style={styles.body}>Your account and personal records are still yours. Shared family access has been removed.</Text>
              <Primary label="Go to your family" onPress={() => router.replace('/(tabs)')} />
            </View>
          ) : null}
          {error && step !== 'confirm' && step !== 'dissolve' && step !== 'owner' ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      )}
    </View>
  );
}

function MenuBlock({
  impact,
  onTransfer,
  onLeave,
  onDissolve,
}: {
  impact: LeaveImpact;
  onTransfer: () => void;
  onLeave: () => void;
  onDissolve: () => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.message}>{impact.familyName}</Text>
      <Text style={styles.body}>{impact.role === 'OWNER' ? 'You are the family owner.' : 'You are a member of this family.'}</Text>
      {impact.role === 'OWNER' ? (
        <Pressable accessibilityRole="button" onPress={onTransfer} style={styles.member}>
          <View style={styles.choiceText}>
            <Text style={styles.choiceLabel}>Transfer ownership</Text>
            <Text style={styles.choiceDetail}>Choose a spouse, adult child, or other adult member. You stay in the family.</Text>
          </View>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" onPress={onLeave} style={styles.member}>
        <View style={styles.choiceText}>
          <Text style={styles.choiceLabel}>Leave family</Text>
          <Text style={styles.choiceDetail}>{impact.canLeave ? 'Your account and personal records stay yours.' : 'See what has to happen before you can leave.'}</Text>
        </View>
        <MaterialSymbol ios="chevron.right" android="chevron_right" size={20} color={stitchColors.onSurfaceVariant} />
      </Pressable>
      {canDissolveFamily(impact) ? <Primary label="Dissolve family" onPress={onDissolve} danger /> : null}
    </View>
  );
}

function BlockedBlock({
  impact,
  onTransfer,
  onDissolve,
  onBack,
}: {
  impact: LeaveImpact;
  onTransfer: () => void;
  onDissolve: () => void;
  onBack: () => void;
}) {
  const canHandOff = canDissolveFamily(impact);
  return (
    <View style={styles.card}>
      <Text style={styles.message}>{impact.role === 'OWNER' ? 'You are the family owner.' : 'You cannot leave yet.'}</Text>
      <Text style={styles.body}>{impact.blockedReason}</Text>
      {canHandOff ? (
        <>
          <Bullet text="Transfer ownership, then leave as a member." />
          <Bullet text="Or dissolve the family. That separates everyone." />
          <Primary label="Transfer ownership" onPress={onTransfer} />
          <Primary label="Dissolve family" onPress={onDissolve} danger />
        </>
      ) : null}
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.secondary}>
        <Text style={styles.secondaryLabel}>Back</Text>
      </Pressable>
    </View>
  );
}

function LeaveGuide({ impact, onLeave }: { impact: LeaveImpact; onLeave: () => void }) {
  return (
    <View style={styles.stack}>
      <Text style={styles.plain}>Leaving does not delete your account. Your personal records stay with you.</Text>
      <View style={styles.card}>
        <Text style={styles.message}>What happens when you leave?</Text>
        <Check text="Your account stays active" />
        <Check text="Your personal documents, accounts, policies, and legacy notes remain yours" />
        <Check text="Your personal records become private" />
        <Check text="Shared access to household records is removed" />
        <Check text="Family members will be notified that you left" />
        <Check text="You can be invited back later" />
      </View>
      <View style={styles.card}>
        <Text style={styles.message}>Can I come back later?</Text>
        <Check text="Yes. An Owner or Full Access member can invite you again" />
        <Check text="You will join using the role assigned in that invitation" />
        <Check text="Family OS can restore your previous family membership information" />
        <Warn text="Private document sharing is not automatically restored" />
        <Warn text="Legacy permissions are not automatically restored" />
        <ExpiryNote iso={impact.restoreUntil} />
      </View>
      <View style={styles.card}>
        <Text style={styles.message}>Resources affected</Text>
        <Count label="Shared Documents" value={impact.sharedDocumentCount} />
        <Count label="Shared Accounts" value={impact.sharedAccountCount ?? 0} />
        <Count label="Shared Tasks" value={impact.sharedTaskCount} />
        <Count label="Shared Members" value={impact.sharedMemberCount} />
        <Text style={styles.body}>You will lose access to these shared household resources after leaving.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.message}>Leaving this Family</Text>
        <Bullet text="Your account stays active" />
        <Bullet text="Your personal records stay with you" />
        <Bullet text="Shared household access will be removed" />
        <Bullet text="You can be invited back later" />
        <Bullet text="Previous family membership can be restored if you rejoin" />
        <Primary label="Leave Family" onPress={onLeave} danger />
      </View>
    </View>
  );
}

function OwnerWarning({ onTransfer }: { onTransfer: () => void }) {
  return (
    <View style={styles.card}>
      <Text style={styles.message}>You must transfer ownership before leaving this family.</Text>
      <Primary label="Transfer Ownership" onPress={onTransfer} />
    </View>
  );
}

function ConfirmBlock({
  confirmation,
  restoreUntil,
  busy,
  error,
  onChange,
  onConfirm,
}: {
  confirmation: string;
  restoreUntil: string;
  busy: boolean;
  error: string | null;
  onChange: (value: string) => void;
  onConfirm: () => void;
}) {
  const ready = confirmation === 'LEAVE' && !busy;
  return (
    <View style={styles.card}>
      <Text style={styles.message}>Type LEAVE to continue</Text>
      <ExpiryNote iso={restoreUntil} />
      <TextInput
        accessibilityLabel="Type LEAVE to continue"
        value={confirmation}
        onChangeText={onChange}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="LEAVE"
        placeholderTextColor={stitchColors.outline}
        style={styles.input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Primary label={busy ? 'Leaving…' : 'Confirm Leave'} disabled={!ready} onPress={onConfirm} danger />
    </View>
  );
}

function OwnerBlock({
  impact,
  busy,
  error,
  onTransfer,
  onDissolve,
  onBack,
}: {
  impact: LeaveImpact;
  busy: boolean;
  error: string | null;
  onTransfer: (member: LeaveImpact['eligibleOwners'][number]) => void;
  onDissolve: () => void;
  onBack: () => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.message}>Choose the new owner.</Text>
      <Text style={styles.body}>You remain a member of {impact.familyName}. Choose a spouse, adult child, or other adult.</Text>
      {impact.eligibleOwners.length > 0 ? null : (
        <Text style={styles.body}>Add the person on the Family tab first. Their name will appear here.</Text>
      )}
      {impact.eligibleOwners.map((member) => (
        <Pressable key={member.memberId ?? member.userId} accessibilityRole="button" disabled={busy} onPress={() => onTransfer(member)} style={styles.member}>
          <View style={styles.choiceText}>
            <Text style={styles.choiceLabel}>{member.fullName}</Text>
            <Text style={styles.choiceDetail}>{member.hasAccount ? member.label : `${member.label} · Needs an account`}</Text>
          </View>
          <Text style={styles.transfer}>{busy ? '…' : 'Make owner'}</Text>
        </Pressable>
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {canDissolveFamily(impact) ? <Primary label="Dissolve family" onPress={onDissolve} danger /> : null}
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.secondary}>
        <Text style={styles.secondaryLabel}>Back</Text>
      </Pressable>
    </View>
  );
}

function DissolveBlock({
  confirmation,
  busy,
  error,
  onChange,
  onBack,
  onConfirm,
}: {
  confirmation: string;
  busy: boolean;
  error: string | null;
  onChange: (value: string) => void;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const ready = confirmation === 'DISSOLVE' && !busy;
  return (
    <View style={styles.card}>
      <Text style={styles.message}>This will separate all members into independent families.</Text>
      <Bullet text="All shared access will be removed." />
      <Bullet text="This action cannot be undone." />
      <Text style={styles.body}>Type DISSOLVE</Text>
      <TextInput
        accessibilityLabel="Type DISSOLVE to continue"
        value={confirmation}
        onChangeText={onChange}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="DISSOLVE"
        placeholderTextColor={stitchColors.outline}
        style={styles.input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Primary label={busy ? 'Dissolving…' : 'Dissolve family'} disabled={!ready} onPress={onConfirm} danger />
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.secondary}>
        <Text style={styles.secondaryLabel}>Back</Text>
      </Pressable>
    </View>
  );
}

function GuardianBlock({ onFamily }: { reason: string | null | undefined; onFamily: () => void }) {
  return (
    <View style={styles.card}>
      <Text style={styles.message}>You cannot leave until another guardian is assigned.</Text>
      <Text style={styles.body}>Assign another guardian, transfer the dependent, or remove the dependent profile before leaving.</Text>
      <Primary label="Open family" onPress={onFamily} />
    </View>
  );
}

function ExpiryNote({ iso }: { iso: string | null | undefined }) {
  const expiry = restorationExpiry(iso);
  if (!expiry) return null;
  const remaining = expiry.days === 1 ? '1 day remaining' : `${expiry.days} days remaining`;
  return (
    <View style={styles.expiry}>
      <Text style={styles.choiceLabel}>Previous membership available for restoration</Text>
      <Text style={styles.body}>Expires on:</Text>
      <Text style={styles.plain}>{expiry.date}</Text>
      <Text style={styles.body}>({remaining})</Text>
    </View>
  );
}

function Check({ text }: { text: string }) {
  return <Text style={styles.bullet}>{`✓  ${text}`}</Text>;
}

function Warn({ text }: { text: string }) {
  return <Text style={styles.bullet}>{`⚠  ${text}`}</Text>;
}

function Bullet({ text }: { text: string }) {
  return <Text style={styles.bullet}>{`\u2022  ${text}`}</Text>;
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.count}>
      <Text style={styles.choiceDetail}>{label}</Text>
      <Text style={styles.countValue}>{value}</Text>
    </View>
  );
}

function Primary({ label, onPress, disabled, danger }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.primary, danger && styles.danger, disabled && styles.disabled]}>
      <Text style={styles.primaryLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: stitchColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  back: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 22,
    color: stitchColors.onSurface,
  },
  spinner: {
    marginTop: 32,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  stack: {
    gap: 12,
  },
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  message: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    color: stitchColors.onSurface,
  },
  body: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurfaceVariant,
  },
  plain: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 22,
    color: stitchColors.onSurface,
  },
  expiry: {
    gap: 2,
  },
  bullet: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurface,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: stitchColors.surfaceContainerHigh,
  },
  countValue: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    color: stitchColors.onSurface,
  },
  section: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onSurface,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
  },
  choiceText: {
    flex: 1,
    gap: 2,
  },
  choiceLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onSurface,
  },
  choiceDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
  },
  transfer: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    color: stitchColors.secondary,
  },
  input: {
    borderWidth: 1,
    borderColor: stitchColors.outlineVariant,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onSurface,
    backgroundColor: stitchColors.surface,
  },
  primary: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: stitchColors.primaryContainer,
  },
  danger: {
    backgroundColor: stitchColors.error,
  },
  disabled: {
    opacity: 0.45,
  },
  primaryLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onPrimary,
  },
  secondary: {
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  secondaryLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    color: stitchColors.onSurfaceVariant,
  },
  error: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    color: stitchColors.error,
  },
});
