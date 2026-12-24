# Authentication and API protection

Access tokens last 15 minutes by default. Refresh tokens last 30 days by default. `JWT_SECRET` must be at least 32 characters and must not be a common placeholder. Access lifetime cannot exceed one hour, and refresh lifetime cannot exceed 90 days.

## Sessions and device login

Logout revokes the current access token, the presented refresh token, and the current device-login credential. Other devices stay signed in. Password reset and account deletion raise `users.session_epoch`, revoke every refresh token, and revoke every device-login credential.

Access and refresh tokens carry the session epoch. A revoked access-token id is stored until that token expires, so a logged-out access token stays invalid after the API process restarts.

Mobile apps keep tokens in Expo SecureStore. Sign-out sends the current refresh token and device-login token, then clears the local biometric credential.

Each biometric enrollment has a server-issued enrollment secret. The secret is stored hashed on the server and kept in Expo SecureStore on the device. Re-enabling biometric login presents that secret, or the current device-login token. The API replaces the credential for that enrollment in one transaction and keeps only one active credential per enrollment. A plain client-provided device id is ignored. A forged secret cannot revoke another enrollment.

Credentials issued before enrollment identity are revoked by migration. Turning off biometric login on this device revokes only that enrollment. Turning it off on all devices revokes every enrollment.

## Web cookies

The web app keeps the access token in memory. The refresh token is stored in the `familyos_refresh` cookie:

- `HttpOnly`
- `Secure` when `NODE_ENV=production` or `COOKIE_SECURE=true`
- `SameSite=Lax`
- `Path=/api/v1/auth`
- host-only, with no `Domain` attribute
- `Max-Age` equal to the refresh lifetime

Web login and refresh responses omit the refresh token. A cookie refresh requires `x-familyos-client: web`. Cookie-authenticated refresh and cookie issuance reject an untrusted `Origin`. CORS allows credentials only for localhost and the `CORS_ORIGIN` allowlist.

## Rate limiting

Login, registration, password reset, refresh, device login, uploads, and Ask AI are rate limited on the server.

Rate-limit state is an in-memory map in the API process. It resets when the process restarts and is not shared across multiple API instances. A production deployment with more than one API process needs a shared store such as Redis or a database table. This project does not add paid infrastructure for that store.

`X-Forwarded-For` is ignored unless `TRUST_PROXY=true`. Set that only when the API sits behind a trusted reverse proxy.

## Registration and recovery

Registration OTP stays off until `REGISTER_OTP_ENABLED=true` and a delivery webhook is configured. Production responses never include a registration or reset code. Password reset responses stay generic whether or not the account exists. A deleted account uses the same login error as an unknown account. Requesting a registration code for an existing account returns the same message as a new request.

Reset codes are hashed, expire after 15 minutes, work once, and lock after 5 failed attempts.

Public launch still needs a real email or SMS delivery provider for registration and recovery codes.
