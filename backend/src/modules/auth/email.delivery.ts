export type EmailPurpose = 'email-verification' | 'password-reset';

export type EmailDelivery = {
  purpose: EmailPurpose;
  destination: string;
  subject: string;
  text: string;
  html: string;
  code: string;
};

export type EmailDeliveryResult = {
  delivered: boolean;
  provider: string;
  status: string;
};

const testInbox: EmailDelivery[] = [];

/** Test-only inbox. Production and development never read codes from here. */
export function takeTestEmailDelivery(): EmailDelivery | null {
  return testInbox.pop() ?? null;
}

export function clearTestEmailDeliveries(): void {
  testInbox.length = 0;
}

export function emailTemplate(purpose: EmailPurpose, code: string): { subject: string; text: string; html: string } {
  const action = purpose === 'password-reset' ? 'reset your Family OS password' : 'verify your Family OS email';
  const expiry = purpose === 'password-reset' ? '15 minutes' : '10 minutes';
  const subject = purpose === 'password-reset' ? 'Your Family OS password reset code' : 'Your Family OS email verification code';
  const text = `Your Family OS code is ${code}. Use it to ${action}. It expires in ${expiry}. If you did not ask for this, you can ignore this email.`;
  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#F7F3EC;font-family:Georgia,serif;color:#1F2A28;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#FFFCF7;border-radius:20px;padding:28px;">
      <tr><td>
        <p style="margin:0 0 8px;color:#0B4D47;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;">Family OS</p>
        <h1 style="margin:0 0 12px;font-size:24px;color:#0B4D47;">${purpose === 'password-reset' ? 'Reset your password' : 'Verify your email'}</h1>
        <p style="margin:0 0 20px;line-height:1.5;">Use this code to ${action}. It expires in ${expiry}.</p>
        <p style="margin:0 0 20px;font-size:32px;letter-spacing:0.2em;color:#0B4D47;font-weight:700;">${code}</p>
        <p style="margin:0;color:#5C6B67;line-height:1.5;">If you did not ask for this, you can ignore this email.</p>
      </td></tr>
    </table>
  </body>
</html>`;
  return { subject, text, html };
}

export async function deliverEmail(input: {
  purpose: EmailPurpose;
  destination: string;
  code: string;
}): Promise<EmailDeliveryResult> {
  const template = emailTemplate(input.purpose, input.code);

  if (process.env.FAMILYOS_TEST_DB === '1') {
    const forced = process.env.EMAIL_DELIVERY_FORCE_FAIL?.trim();
    if (forced) {
      return { delivered: false, provider: 'test', status: forced };
    }
    testInbox.push({ ...input, ...template });
    return { delivered: true, provider: 'test', status: 'delivered' };
  }

  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  if (brevoKey && senderEmail) {
    return sendBrevoEmail({
      apiKey: brevoKey,
      senderEmail,
      senderName: process.env.BREVO_SENDER_NAME?.trim() || 'Family OS',
      destination: input.destination,
      ...template,
    });
  }

  const webhook = process.env.RECOVERY_DELIVERY_URL?.trim();
  if (webhook) {
    return sendWebhookEmail({
      webhook,
      destination: input.destination,
      ...template,
    });
  }

  console.error('Email delivery is not configured');
  return { delivered: false, provider: 'unconfigured', status: 'unconfigured' };
}

async function sendBrevoEmail(input: {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  destination: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailDeliveryResult> {
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': input.apiKey,
      },
      body: JSON.stringify({
        sender: { name: input.senderName, email: input.senderEmail },
        to: [{ email: input.destination }],
        subject: input.subject,
        htmlContent: input.html,
        textContent: input.text,
      }),
    });
    if (response.status === 429) {
      console.error('Email delivery quota reached');
      return { delivered: false, provider: 'brevo', status: 'quota' };
    }
    if (!response.ok) {
      console.error('Email delivery failed');
      return { delivered: false, provider: 'brevo', status: response.status === 401 || response.status === 403 ? 'sender' : 'rejected' };
    }
    return { delivered: true, provider: 'brevo', status: 'delivered' };
  } catch {
    console.error('Email delivery failed');
    return { delivered: false, provider: 'brevo', status: 'unavailable' };
  }
}

async function sendWebhookEmail(input: {
  webhook: string;
  destination: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailDeliveryResult> {
  try {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const token = process.env.RECOVERY_DELIVERY_TOKEN?.trim();
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(input.webhook, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        channel: 'email',
        destination: input.destination,
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
    });
    if (!response.ok) {
      console.error('Email delivery failed');
      return { delivered: false, provider: 'webhook', status: 'rejected' };
    }
    return { delivered: true, provider: 'webhook', status: 'delivered' };
  } catch {
    console.error('Email delivery failed');
    return { delivered: false, provider: 'webhook', status: 'unavailable' };
  }
}
