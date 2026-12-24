# Account recovery

The forgot-password and reset-password screens are unchanged.

## Flow

1. The person enters an email or mobile number.
2. The API always returns the same generic message, whether or not an account exists.
3. If an account exists and a code was not issued in the last 60 seconds, the API stores a SHA-256 hash of a 6-digit code that expires in 15 minutes.
4. Delivery uses the configured recovery provider.
5. The person submits the code and a new password.
6. A successful reset is single-use, then refresh tokens and device-login tokens for that account are revoked.

## Controls

- Codes are hashed at rest.
- Five incorrect attempts consume the code.
- Expired codes are rejected.
- Reset codes are not returned by the API.
- Reset codes are not written to logs.
- Unknown accounts still receive the generic message.

## Delivery configuration

Set these in the server environment. Do not commit them.

| Variable | Purpose |
| --- | --- |
| `RECOVERY_DELIVERY_URL` | HTTPS endpoint that accepts `{ channel, destination, subject, text }` |
| `RECOVERY_DELIVERY_TOKEN` | Optional bearer token for that endpoint |

If the URL is unset, the API still returns the generic message and records that delivery is not configured. Production recovery is not enabled until a real provider test succeeds.

Tests use an in-memory inbox on `familyos_test` only. They do not send messages to real people.
