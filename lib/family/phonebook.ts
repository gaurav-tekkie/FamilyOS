import { Platform } from 'react-native';
import { Contact, requestPermissionsAsync } from 'expo-contacts';

export type PhonebookContact = {
  contactName: string;
  phone: string;
  email: string;
};

export async function pickPhonebookContact(): Promise<PhonebookContact | null> {
  if (Platform.OS === 'web') {
    throw new Error('Open Family OS on your phone to choose a contact from the phonebook.');
  }
  const permission = await requestPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('Allow contacts access so Family OS can copy the name and phone number.');
  }
  const contact = await Contact.presentPicker();
  if (!contact) return null;
  const picked = await readPickedContact(contact);
  if (!picked.phone && picked.contactName === 'Contact') {
    throw new Error('Could not read that contact. Allow contacts access, then pick the person again.');
  }
  return picked;
}

async function readPickedContact(contact: Contact): Promise<PhonebookContact> {
  const details = await callMethod<Record<string, unknown>>(contact, 'getDetails');
  if (details) return fromDetails(details);
  const [fullName, givenName, familyName, phones, emails] = await Promise.all([
    callMethod<string>(contact, 'getFullName'),
    callMethod<string | null>(contact, 'getGivenName'),
    callMethod<string | null>(contact, 'getFamilyName'),
    callMethod<unknown>(contact, 'getPhones'),
    callMethod<unknown>(contact, 'getEmails'),
  ]);
  return {
    contactName: personName(fullName, givenName, familyName),
    phone: choosePhone(asList(phones)),
    email: storedEmail(firstEmail(asList(emails))),
  };
}

async function callMethod<T>(target: object, name: string, args: unknown[] = []): Promise<T | null> {
  const method = (target as Record<string, unknown>)[name];
  if (typeof method !== 'function') return null;
  try {
    const result = (method as (...input: unknown[]) => unknown).apply(target, args);
    if (result && typeof (result as Promise<T>).then === 'function') return await (result as Promise<T>);
    return (result as T) ?? null;
  } catch {
    return null;
  }
}

function fromDetails(details: Record<string, unknown>): PhonebookContact {
  return {
    contactName: personName(text(details.fullName), text(details.givenName), text(details.familyName), text(details.name)),
    phone: choosePhone(asList(details.phones ?? details.phoneNumbers)),
    email: storedEmail(firstEmail(asList(details.emails))),
  };
}

function asList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object');
}

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function personName(fullName?: string | null, givenName?: string | null, familyName?: string | null, displayName?: string | null): string {
  const full = fullName?.trim() || displayName?.trim();
  if (full) return singleName(full);
  const combined = [givenName, familyName].map((part) => part?.trim()).filter(Boolean).join(' ');
  return singleName(combined) || 'Contact';
}

export function singleName(value: string): string {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && parts.length % 2 === 0) {
    const half = parts.length / 2;
    const left = parts.slice(0, half).join(' ');
    const right = parts.slice(half).join(' ');
    if (left.toLowerCase() === right.toLowerCase()) return left;
  }
  return parts.join(' ');
}

function choosePhone(phones: Record<string, unknown>[]): string {
  const ranked = [...phones].sort((left, right) => Number(/mobile/i.test(text(right.label) ?? '')) - Number(/mobile/i.test(text(left.label) ?? '')));
  for (const phone of ranked) {
    const stored = storedPhone(text(phone.number) ?? text(phone.digits) ?? text(phone.phoneNumber) ?? '');
    if (stored) return stored;
  }
  return '';
}

function firstEmail(emails: Record<string, unknown>[]): string {
  return text(emails.find((item) => text(item.address) || text(item.email))?.address) ?? text(emails[0]?.email) ?? '';
}

export function storedPhone(raw: string): string {
  const compact = raw.trim().replace(/[^\d+]/g, '');
  const normalized = compact.startsWith('+') ? `+${compact.slice(1).replace(/\+/g, '')}` : compact.replace(/\+/g, '');
  if (!normalized) return '';
  if (normalized.length <= 20) return normalized;
  return normalized.replace(/\D/g, '').slice(-15);
}

function storedEmail(raw: string): string {
  const email = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}
