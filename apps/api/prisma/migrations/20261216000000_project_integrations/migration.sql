CREATE TABLE "IntegrationDestination" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "encryptedSecret" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "events" JSONB NOT NULL DEFAULT '["project.created"]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IntegrationDestination_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntegrationDelivery" (
    "id" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT,
    "externalId" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IntegrationDelivery_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "IntegrationDelivery_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "IntegrationDestination"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "IntegrationDestination_provider_enabled_idx" ON "IntegrationDestination"("provider", "enabled");
CREATE UNIQUE INDEX "IntegrationDelivery_integrationId_event_entityId_key" ON "IntegrationDelivery"("integrationId", "event", "entityId");
CREATE INDEX "IntegrationDelivery_status_nextAttemptAt_idx" ON "IntegrationDelivery"("status", "nextAttemptAt");
CREATE INDEX "IntegrationDelivery_integrationId_createdAt_idx" ON "IntegrationDelivery"("integrationId", "createdAt");

UPDATE "Role" SET "permissions" = "permissions" || '["integrations.manage"]'::jsonb
  WHERE "key" IN ('admin', 'super_admin') AND NOT ("permissions" @> '["integrations.manage"]'::jsonb);
