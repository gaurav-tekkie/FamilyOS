import { api, ApiError } from '@/lib/api/client';
import type { AssetInput, AssetPatch, FinancialAsset } from '@/lib/assets/types';

export type AssetNominee = {
  id: string;
  assetId: string;
  nomineeName: string | null;
  relationship: string | null;
  percentageShare: number | null;
};

export type NomineeInput = {
  nomineeName: string;
  relationship?: 'OTHER';
  percentageShare?: number | null;
};

export function listAssets(assetType?: string, includeDeleted = false): Promise<FinancialAsset[]> {
  const params = new URLSearchParams();
  if (assetType) params.set('assetType', assetType);
  if (includeDeleted) params.set('includeDeleted', 'true');
  const query = params.size ? `?${params.toString()}` : '';
  return api<FinancialAsset[]>(`/financial-assets${query}`);
}

export function getAsset(id: string): Promise<FinancialAsset> {
  return api<FinancialAsset>(`/financial-assets/${id}`);
}

export function createAsset(input: AssetInput): Promise<FinancialAsset> {
  return api<FinancialAsset>('/financial-assets', { method: 'POST', body: input });
}

export function updateAsset(id: string, input: AssetPatch): Promise<FinancialAsset> {
  return api<FinancialAsset>(`/financial-assets/${id}`, { method: 'PATCH', body: input });
}

export function deleteAsset(id: string): Promise<void> {
  return api<void>(`/financial-assets/${id}`, { method: 'DELETE' });
}

export function restoreAsset(id: string): Promise<FinancialAsset> {
  return api<FinancialAsset>(`/financial-assets/${id}/restore`, { method: 'POST' });
}

export function purgeAsset(id: string): Promise<void> {
  return api<void>(`/financial-assets/${id}/purge`, { method: 'POST' });
}

export function listNominees(assetId: string): Promise<AssetNominee[]> {
  return api<AssetNominee[]>(`/financial-assets/${assetId}/nominees`);
}

export function addNominee(assetId: string, input: NomineeInput): Promise<AssetNominee> {
  return api<AssetNominee>(`/financial-assets/${assetId}/nominees`, { method: 'POST', body: input });
}

export function updateNominee(assetId: string, nomineeId: string, input: NomineeInput): Promise<AssetNominee> {
  return api<AssetNominee>(`/financial-assets/${assetId}/nominees/${nomineeId}`, { method: 'PATCH', body: input });
}

export function deleteNominee(assetId: string, nomineeId: string): Promise<void> {
  return api<void>(`/financial-assets/${assetId}/nominees/${nomineeId}`, { method: 'DELETE' });
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
