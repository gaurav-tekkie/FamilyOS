-- Development-only Legacy simulation state. Isolated to familyos_test by the API.
CREATE TABLE IF NOT EXISTS "legacy_simulation_households" (
    "family_id" UUID NOT NULL,
    "virtual_now" TIMESTAMP(6) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_simulation_households_pkey" PRIMARY KEY ("family_id")
);

CREATE TABLE IF NOT EXISTS "legacy_simulation_events" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "event_type" VARCHAR(80) NOT NULL,
    "message" VARCHAR(300) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_simulation_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "legacy_simulation_contacts" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "purpose" VARCHAR(40) NOT NULL,
    "channel" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_simulation_contacts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_legacy_simulation_events_family" ON "legacy_simulation_events"("family_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_legacy_simulation_contacts_case" ON "legacy_simulation_contacts"("case_id", "purpose", "status");

ALTER TABLE "legacy_simulation_households"
  ADD CONSTRAINT "legacy_simulation_households_family_id_fkey"
  FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "legacy_simulation_events"
  ADD CONSTRAINT "legacy_simulation_events_family_id_fkey"
  FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "legacy_simulation_contacts"
  ADD CONSTRAINT "legacy_simulation_contacts_family_id_fkey"
  FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
