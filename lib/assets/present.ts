import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

import { stitchColors } from '@/constants/stitch';
import type { FinancialAsset } from '@/lib/assets/types';

const DAY = 24 * 60 * 60 * 1000;

export function assetNeedsAttention(asset: FinancialAsset): boolean {
  if (!asset.documentAvailable) return true;
  if (asset.assetStatus === 'EXPIRED' || asset.assetStatus === 'INACTIVE') return true;
  return dueSoon(asset.renewalDate) || dueSoon(asset.maturityDate);
}

export function assetMeta(asset: FinancialAsset): string {
  return asset.assetType.replace(/_/g, ' ');
}

export function assetDetail(asset: FinancialAsset): string {
  const access = asset.familyAccessible ? 'Family can access' : 'Private';
  const value = asset.estimatedValue === null ? null : formatValue(asset.estimatedValue);
  const place = asset.institutionName;
  return [access, place, value].filter(Boolean).join(' • ');
}

export function assetIcon(asset: FinancialAsset): {
  ios: SFSymbol;
  android: AndroidSymbol;
  background: string;
  color: string;
} {
  if (asset.assetType === 'LOAN') {
    return {
      ios: 'creditcard',
      android: 'credit_card',
      background: stitchColors.secondaryFixed,
      color: stitchColors.secondary,
    };
  }
  if (asset.assetType === 'EMERGENCY_INFO') {
    return {
      ios: 'key',
      android: 'key',
      background: stitchColors.surfaceContainerHigh,
      color: stitchColors.primary,
    };
  }
  return {
    ios: 'building.columns',
    android: 'account_balance',
    background: stitchColors.surfaceContainerHigh,
    color: stitchColors.primary,
  };
}

function dueSoon(date: string | null): boolean {
  if (!date) return false;
  return new Date(`${date}T00:00:00`).getTime() - Date.now() <= 30 * DAY;
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}
