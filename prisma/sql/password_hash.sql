-- Credential column for local JWT login.
-- The original FamilyOS DDL does not store passwords.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
