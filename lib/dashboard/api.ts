import { api } from '@/lib/api/client';
import type { HomeDashboard, LegacyRoles, LegacyStatus, VaultMetric, VaultSummaryCounts } from '@/lib/dashboard/types';

export function home(): Promise<HomeDashboard> {
  return api<HomeDashboard>('/dashboard/home');
}

export function legacyRoles(): Promise<LegacyRoles> {
  return api<LegacyRoles>('/dashboard/legacy-roles');
}

export function legacyStatus(): Promise<LegacyStatus> {
  return api<LegacyStatus>('/dashboard/legacy-status');
}

export function vaultMetrics(): Promise<VaultMetric[]> {
  return api<VaultMetric[]>('/dashboard/vault-metrics');
}

export function vaultSummary(): Promise<VaultSummaryCounts> {
  return api<VaultSummaryCounts>('/dashboard/vault-summary');
}
