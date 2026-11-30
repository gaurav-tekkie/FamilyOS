import { Linking } from 'react-native';

export function dialable(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const number = phone.replace(/[^\d+]/g, '');
  return number.length >= 3 ? number : null;
}

export function dial(phone: string | null | undefined): boolean {
  const number = dialable(phone);
  if (!number) return false;
  Linking.openURL(`tel:${number}`).catch(() => undefined);
  return true;
}
