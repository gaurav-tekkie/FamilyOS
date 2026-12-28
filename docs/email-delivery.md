# Email delivery

Family OS sends email verification and password-reset messages through one backend adapter.

No email provider is configured in the local environment yet. Real delivery stays off until Brevo credentials and a verified sender are added on the server.

## Preferred provider

Brevo Free Plan. It supports transactional email through the HTTPS API. The free plan currently allows 300 emails per day. Do not upgrade or buy a domain unless you choose to.

## Manual Brevo setup

1. Create a free Brevo account at https://www.brevo.com.
2. Open Settings → Senders, Domains & Dedicated IPs → Senders.
3. Add the sender address Family OS should use, then enter the 6-digit code Brevo emails to that inbox.
4. Optional but recommended: authenticate a domain you already own with Brevo's DKIM records. A purchased domain is not required for a verified sender.
5. Open Settings → SMTP & API → API Keys and create an API key.
6. Put the values below in the backend environment only. Do not add them to Expo, `EXPO_PUBLIC_*`, or Git.

| Variable | Purpose |
| --- | --- |
| `BREVO_API_KEY` | Brevo API key |
| `BREVO_SENDER_EMAIL` | Verified sender address |
| `BREVO_SENDER_NAME` | Optional sender name. Defaults to `Family OS`. |

If Brevo is unset, the existing `RECOVERY_DELIVERY_URL` webhook can still deliver messages. If neither is set, the API keeps the generic response and records that delivery is not configured.

## Recovery limitation

Password recovery by email works only after that exact address is verified. Mobile recovery is unchanged. An account with only an unverified email and no mobile number can still sign in with its password, but it cannot receive an email reset code until the address is verified.

## Test delivery

Integration tests use `familyos_test` and an in-memory inbox. They do not send real email. Do not treat delivery as proven until a message arrives in a controlled test inbox.
