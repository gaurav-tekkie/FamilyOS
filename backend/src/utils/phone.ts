export const MOBILE_MESSAGE = 'Enter a 10-digit mobile number, without the country code.';

/** Ten national digits. A leading 0 or 91 country code is removed and not counted. */
export function nationalMobile(mobile: string | null | undefined): string | null {
  if (!mobile?.trim()) return null;
  let digits = mobile.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  return digits.length === 10 ? digits : null;
}

export function phoneKey(mobile: string | null | undefined): string | null {
  return nationalMobile(mobile);
}

/** Short service numbers such as 100, 108, or 112. Personal mobiles use nationalMobile. */
export function serviceNumber(mobile: string | null | undefined): string | null {
  const digits = mobile?.replace(/\D/g, '').replace(/^0+/, '') ?? '';
  return digits.length >= 3 && digits.length <= 6 ? digits : null;
}
