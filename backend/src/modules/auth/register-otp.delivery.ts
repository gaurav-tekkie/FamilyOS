export type RegisterOtpDelivery = {
  channel: 'email' | 'mobile';
  destination: string;
  code: string;
};

const testInbox: RegisterOtpDelivery[] = [];

export function takeTestRegisterOtpDelivery(): RegisterOtpDelivery | null {
  return testInbox.pop() ?? null;
}

export function clearTestRegisterOtpDeliveries(): void {
  testInbox.length = 0;
}

export async function deliverRegisterOtp(target: { email: string | null; mobile: string | null }, code: string): Promise<void> {
  const destination = target.mobile ?? target.email;
  if (!destination) return;
  const channel: RegisterOtpDelivery['channel'] = target.mobile ? 'mobile' : 'email';

  if (process.env.FAMILYOS_TEST_DB === '1') {
    testInbox.push({ channel, destination, code });
    return;
  }

  const webhook = process.env.RECOVERY_DELIVERY_URL?.trim() || process.env.REGISTER_OTP_DELIVERY_URL?.trim();
  if (!webhook) {
    console.error('Registration OTP delivery is not configured');
    return;
  }

  try {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const token = process.env.RECOVERY_DELIVERY_TOKEN?.trim() || process.env.REGISTER_OTP_DELIVERY_TOKEN?.trim();
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(webhook, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        channel,
        destination,
        subject: 'Your Family OS registration code',
        text: `Your Family OS registration code is ${code}. It expires in 10 minutes.`,
      }),
    });
    if (!response.ok) console.error('Registration OTP delivery failed');
  } catch {
    console.error('Registration OTP delivery failed');
  }
}

export function registerOtpEnabled(): boolean {
  return process.env.REGISTER_OTP_ENABLED === 'true';
}
