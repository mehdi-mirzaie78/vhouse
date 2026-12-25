ALTER TABLE "IntegrationDestination" ADD COLUMN "topics" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "IntegrationDestination" ADD COLUMN "backfilledEvents" JSONB NOT NULL DEFAULT '[]';

-- Channels are no longer supported. Existing destinations stay off until an admin sets a forum group.
UPDATE "IntegrationDestination" SET "enabled" = false WHERE "provider" = 'telegram';
