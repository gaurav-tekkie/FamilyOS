import { deliverEmail } from './email.delivery.js';

export type RecoveryDelivery = {
  channel: 'email' | 'mobile';
  destination: string;
  code: string;
};

export type RecoveryDeliveryResult = {
  delivered: boolean;
  provider: string;
};

const testInbox: RecoveryDelivery[] = [];

/** Test-only inbox. Production and development never read codes from here. */
export function takeTestRecoveryDelivery(): RecoveryDelivery | null {
  return testInbox.pop() ?? null;
}

export function clearTestRecoveryDeliveries(): void {
  testInbox.length = 0;
}

export async function deliverPasswordResetCode(target: { email: string | null; mobile: string | null }, code: string): Promise<RecoveryDeliveryResult> {
  const destination = target.email ?? target.mobile;
  if (!destination) return { delivered: false, provider: 'none' };
  const channel: RecoveryDelivery['channel'] = target.email ? 'email' : 'mobile';

  if (process.env.FAMILYOS_TEST_DB === '1') {
    if (channel === 'email') {
      const result = await deliverEmail({ purpose: 'password-reset', destination, code });
      if (result.delivered) {
        testInbox.push({ channel, destination, code });
      }
      return { delivered: result.delivered, provider: result.provider };
    }
    testInbox.push({ channel, destination, code });
    return { delivered: true, provider: 'test' };
  }

  if (channel === 'email') {
    const result = await deliverEmail({ purpose: 'password-reset', destination, code });
    return { delivered: result.delivered, provider: result.provider };
  }

  const webhook = process.env.RECOVERY_DELIVERY_URL?.trim();
  if (!webhook) {
    console.error('Password reset delivery is not configured');
    return { delivered: false, provider: 'unconfigured' };
  }

  try {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const token = process.env.RECOVERY_DELIVERY_TOKEN?.trim();
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(webhook, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        channel,
        destination,
        subject: 'Your Family OS password reset code',
        text: `Your Family OS password reset code is ${code}. It expires in 15 minutes.`,
      }),
    });
    if (!response.ok) {
      console.error('Password reset delivery failed');
      return { delivered: false, provider: 'webhook' };
    }
    return { delivered: true, provider: 'webhook' };
  } catch {
    console.error('Password reset delivery failed');
    return { delivered: false, provider: 'webhook' };
  }
}
