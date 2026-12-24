# Current API routes

This inventory supplements `openapi.yaml`. The YAML file remains in the repository and is incomplete relative to the live Express mounts in `backend/src/app.ts`.

All routes below are under `/api/v1`. Authenticated routes require a bearer token unless noted.

## Auth

- `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`
- `POST /auth/forgot-password`, `/auth/reset-password`
- `POST /auth/device-login`, `/auth/device-login/enable`, `/auth/device-login/disable`
- `POST /auth/register/otp` returns 404 unless `REGISTER_OTP_ENABLED=true`
- `GET|PATCH|DELETE /auth/me`, photo routes

Forgot-password always returns a generic message. Reset codes are never returned.

## Current family

- `/families/current` and member, invitation, photo, leave, and card-photo routes
- `/documents`, `/financial-assets`, `/instructions`, `/confidential-instructions`
- Archive restore and purge routes on documents, assets, contacts, members, findings, and instructions
- `/readiness-assessment` and calculate, history, findings, onboarding
- `/dashboard/home`, `/dashboard/vault-summary`
- `/ai/ask`, `/ai/emergency`
- `/legacy-release-rules` plus `/verification` and `/setup`
- `/family/leave-impact`, `/family/leave`, `/family/transfer-ownership`, `/family/dissolve`, `/family/audit`
- `/notifications`, `/emergency-contacts`

## Vault fields

Document and asset responses include `visibility`, `createdByUserId`, and share lists. Writable visibility is `PRIVATE`, `SHARED`, or `HOUSEHOLD`. `LEGACY` remains a historical read value.

## Family-scoped mounts

`/families/:familyId/...` still exists for members, assets, documents, instructions, readiness, notifications, legacy rules, and Ask.
