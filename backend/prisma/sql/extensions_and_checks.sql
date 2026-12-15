-- Restores PostgreSQL features from Database DDL Ready PostgreSQL.txt
-- that schema.prisma cannot declare.
--
-- Run the extension before the first migration that uses uuid_generate_v4().
-- Run the CHECK constraints after the tables exist.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

ALTER TABLE families
  ADD CONSTRAINT families_inactivity_threshold_days_check
  CHECK (inactivity_threshold_days > 0);

ALTER TABLE family_members
  ADD CONSTRAINT family_members_access_level_check
  CHECK (access_level BETWEEN 0 AND 4);

ALTER TABLE family_members
  ADD CONSTRAINT family_members_profile_completion_pct_check
  CHECK (profile_completion_pct BETWEEN 0 AND 100);

ALTER TABLE financial_assets
  ADD CONSTRAINT financial_assets_asset_name_check
  CHECK (length(trim(asset_name)) > 0);

ALTER TABLE financial_assets
  ADD CONSTRAINT financial_assets_estimated_value_check
  CHECK (estimated_value >= 0);

ALTER TABLE financial_assets
  ADD CONSTRAINT financial_assets_completeness_percentage_check
  CHECK (completeness_percentage BETWEEN 0 AND 100);

ALTER TABLE asset_nominees
  ADD CONSTRAINT asset_nominees_percentage_share_check
  CHECK (percentage_share >= 0 AND percentage_share <= 100);

ALTER TABLE family_instructions
  ADD CONSTRAINT family_instructions_priority_order_check
  CHECK (priority_order > 0);

ALTER TABLE emergency_contacts
  ADD CONSTRAINT emergency_contacts_priority_order_check
  CHECK (priority_order > 0);

ALTER TABLE readiness_assessment
  ADD CONSTRAINT readiness_assessment_overall_score_check
  CHECK (overall_score BETWEEN 0 AND 100);

ALTER TABLE readiness_assessment
  ADD CONSTRAINT readiness_assessment_visibility_score_check
  CHECK (visibility_score BETWEEN 0 AND 100);

ALTER TABLE readiness_assessment
  ADD CONSTRAINT readiness_assessment_family_access_score_check
  CHECK (family_access_score BETWEEN 0 AND 100);

ALTER TABLE readiness_assessment
  ADD CONSTRAINT readiness_assessment_documentation_score_check
  CHECK (documentation_score BETWEEN 0 AND 100);

ALTER TABLE readiness_assessment
  ADD CONSTRAINT readiness_assessment_continuity_score_check
  CHECK (continuity_score BETWEEN 0 AND 100);

ALTER TABLE readiness_assessment
  ADD CONSTRAINT readiness_assessment_financial_hygiene_score_check
  CHECK (financial_hygiene_score BETWEEN 0 AND 100);

ALTER TABLE onboarding_progress
  ADD CONSTRAINT onboarding_progress_completed_percentage_check
  CHECK (completed_percentage BETWEEN 0 AND 100);

ALTER TABLE readiness_score_history
  ADD CONSTRAINT readiness_score_history_overall_score_check
  CHECK (overall_score BETWEEN 0 AND 100);

ALTER TABLE readiness_score_history
  ADD CONSTRAINT readiness_score_history_visibility_score_check
  CHECK (visibility_score BETWEEN 0 AND 100);

ALTER TABLE readiness_score_history
  ADD CONSTRAINT readiness_score_history_family_access_score_check
  CHECK (family_access_score BETWEEN 0 AND 100);

ALTER TABLE readiness_score_history
  ADD CONSTRAINT readiness_score_history_documentation_score_check
  CHECK (documentation_score BETWEEN 0 AND 100);

ALTER TABLE readiness_score_history
  ADD CONSTRAINT readiness_score_history_continuity_score_check
  CHECK (continuity_score BETWEEN 0 AND 100);

ALTER TABLE readiness_score_history
  ADD CONSTRAINT readiness_score_history_financial_hygiene_score_check
  CHECK (financial_hygiene_score BETWEEN 0 AND 100);

ALTER TABLE confidential_instructions
  ADD CONSTRAINT confidential_instructions_release_after_days_check
  CHECK (release_after_days >= 0);

ALTER TABLE legacy_release_rules
  ADD CONSTRAINT legacy_release_rules_inactivity_days_check
  CHECK (inactivity_days >= 0);

ALTER TABLE legacy_release_rules
  ADD CONSTRAINT legacy_release_rules_required_approvals_check
  CHECK (required_approvals >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS uq_family_memberships_one_owner
  ON family_memberships (family_id)
  WHERE role = 'OWNER';
