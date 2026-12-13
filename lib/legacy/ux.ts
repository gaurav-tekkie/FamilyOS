import type { LegacyReleaseRule } from '@/lib/legacy/api';
import type { LegacySafeguard, LegacyStatus } from '@/lib/dashboard/types';

export type LegacyNextStepAction = 'rule' | 'executor' | 'secret' | 'beneficiary' | 'guide' | 'vault' | 'family' | 'complete';

export type LegacyNextStep = {
  action: LegacyNextStepAction;
  headline: string;
  detail: string;
  buttonLabel: string;
  recommendedSafeguardId: string | null;
};

export type LegacyRecommendedProgress = {
  met: number;
  total: number;
  completed: LegacySafeguard[];
  remaining: LegacySafeguard[];
};

const FRIENDLY_SAFEGUARD: Record<string, string> = {
  readiness: 'Family plan reviewed',
  release: 'Sharing preferences',
  nominees: 'People you care for',
  executors: 'Trusted helpers',
  documents: 'Important documents',
  contacts: 'Important contacts',
};

export function friendlySafeguardLabel(safeguard: LegacySafeguard): string {
  return FRIENDLY_SAFEGUARD[safeguard.id] ?? safeguard.label;
}

export function legacyRecommendedProgress(status: LegacyStatus | null): LegacyRecommendedProgress {
  const safeguards = (status?.safeguards ?? []).filter((item) => item.id !== 'readiness');
  const completed = safeguards.filter((item) => item.met);
  const remaining = safeguards.filter((item) => !item.met);
  return { met: completed.length, total: safeguards.length, completed, remaining };
}

export function legacyProgressSubtitle(progress: LegacyRecommendedProgress): string {
  if (progress.total === 0) {
    return 'Recommended steps will appear as you set up your family';
  }
  return `${progress.met} of ${progress.total} recommended steps completed`;
}

export function legacyStatusHeadline(progress: LegacyRecommendedProgress): string {
  if (progress.total === 0) return 'Your family plan';
  if (progress.remaining.length === 0) return 'Your family plan looks complete';
  return 'Family plan progressing';
}

export function readinessModalTitle(progress: LegacyRecommendedProgress): string {
  if (progress.total === 0) return 'Recommended steps';
  if (progress.remaining.length === 0) return 'All recommended steps are complete';
  return 'Recommended steps for your family';
}

export type SharingChoiceDef = {
  id: string;
  title: string;
  explanation: string;
  helpTitle: string;
  helpMessage: string;
};

export const SHARING_CHOICE_DEFS: SharingChoiceDef[] = [
  {
    id: 'owner_approve',
    title: 'Only when I approve',
    explanation: 'Information stays private until you choose to share it.',
    helpTitle: 'Only when I approve',
    helpMessage: 'You decide when information becomes available. Nothing is shared without your action.',
  },
  {
    id: 'check_in',
    title: 'If I stop checking in',
    explanation: 'Sharing can begin if you miss regular check-ins for the period you set.',
    helpTitle: 'If I stop checking in',
    helpMessage: 'You set how many days without a check-in before your sharing preferences may apply.',
  },
  {
    id: 'helpers_agree',
    title: 'Multiple trusted helpers must agree',
    explanation: 'Several trusted helpers may need to confirm before information is shared.',
    helpTitle: 'Multiple trusted helpers must agree',
    helpMessage: 'You choose how many trusted helpers must agree before sharing can proceed.',
  },
  {
    id: 'never_auto',
    title: 'Never automatically',
    explanation: 'Information is not shared on its own; your plan stays paused until you turn sharing on.',
    helpTitle: 'Never automatically',
    helpMessage: 'With sharing paused or off, nothing becomes available without you changing your preferences.',
  },
];

export function sharingChoiceActive(choiceId: string, rule: LegacyReleaseRule | null): boolean {
  if (!rule) return false;
  switch (choiceId) {
    case 'owner_approve':
      return rule.ownerReleaseEnabled;
    case 'check_in':
      return rule.inactivityDays != null && rule.inactivityDays > 0;
    case 'helpers_agree':
      return rule.requiredApprovals >= 2;
    case 'never_auto':
      return rule.status === 'DISABLED' || rule.status === 'PAUSED';
    default:
      return false;
  }
}

export function sharingChoiceSummary(choiceId: string, rule: LegacyReleaseRule): string | null {
  switch (choiceId) {
    case 'owner_approve':
      return rule.ownerReleaseEnabled ? 'You approve sharing' : null;
    case 'check_in':
      return rule.inactivityDays != null ? `After ${rule.inactivityDays} days without check-in` : null;
    case 'helpers_agree':
      if (rule.requiredApprovals >= 2) {
        return `${rule.requiredApprovals} helpers must agree`;
      }
      if (rule.requiredApprovals === 1) {
        return '1 helper must agree';
      }
      return null;
    case 'never_auto':
      if (rule.status === 'DISABLED') return 'Sharing is off';
      if (rule.status === 'PAUSED') return 'Sharing is paused';
      return null;
    default:
      return null;
  }
}

type NextStepInput = {
  status: LegacyStatus | null;
  guideCount: number;
  secretCount: number;
  hasRule: boolean;
};

function safeguardMet(status: LegacyStatus | null, id: string): boolean {
  return status?.safeguards.some((item) => item.id === id && item.met) ?? false;
}

export function pickLegacyNextStep({ status, guideCount, secretCount, hasRule }: NextStepInput): LegacyNextStep {
  if (!hasRule || !safeguardMet(status, 'release')) {
    return {
      action: 'rule',
      headline: 'Configure sharing preferences',
      detail: 'Choose how and when information can become available to people you trust.',
      buttonLabel: 'Configure sharing preferences',
      recommendedSafeguardId: 'release',
    };
  }
  if (!safeguardMet(status, 'executors')) {
    return {
      action: 'executor',
      headline: 'Add a trusted helper',
      detail: 'Choose someone who can support your family according to your sharing preferences.',
      buttonLabel: 'Add a trusted helper',
      recommendedSafeguardId: 'executors',
    };
  }
  if (secretCount === 0) {
    return {
      action: 'secret',
      headline: 'Add secure information',
      detail: 'Save sensitive details privately until your sharing preferences allow access.',
      buttonLabel: 'Add secure information',
      recommendedSafeguardId: null,
    };
  }
  if (!safeguardMet(status, 'nominees')) {
    return {
      action: 'beneficiary',
      headline: 'Add someone you care for',
      detail: 'Link an important person to a family record so their role is clear.',
      buttonLabel: 'Add someone you care for',
      recommendedSafeguardId: 'nominees',
    };
  }
  if (guideCount === 0) {
    return {
      action: 'guide',
      headline: 'Create your first family instruction',
      detail: 'Leave practical steps your loved ones can follow when it matters.',
      buttonLabel: 'Create your first family instruction',
      recommendedSafeguardId: null,
    };
  }
  const missing = (status?.safeguards ?? []).filter((item) => !item.met && item.id !== 'readiness');
  if (missing.length > 0) {
    const first = missing[0];
    if (first.id === 'documents') {
      return {
        action: 'vault',
        headline: 'Add important documents',
        detail: 'Store documents in your vault so your family can find them when needed.',
        buttonLabel: 'Open vault',
        recommendedSafeguardId: 'documents',
      };
    }
    if (first.id === 'contacts') {
      return {
        action: 'family',
        headline: 'Add important contacts',
        detail: 'On the Family tab, scroll to Emergency Contacts. A spouse, parent, or guardian with a phone number counts, or add someone there.',
        buttonLabel: 'Open emergency contacts',
        recommendedSafeguardId: 'contacts',
      };
    }
  }
  return {
    action: 'complete',
    headline: 'You are in good shape',
    detail: 'Your plan is in place. Check in occasionally to keep it current.',
    buttonLabel: '',
    recommendedSafeguardId: null,
  };
}