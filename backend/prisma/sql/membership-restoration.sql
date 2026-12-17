CREATE TABLE IF NOT EXISTS membership_restorations (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  phone_key varchar(10) NOT NULL,
  previous_role family_role NOT NULL,
  relationship varchar(20) NOT NULL,
  left_at timestamp(6) NOT NULL,
  restore_until timestamp(6) NOT NULL,
  consumed_at timestamp(6),
  snapshot jsonb NOT NULL,
  created_at timestamp(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_membership_restorations_family_user
  ON membership_restorations (family_id, user_id);
