-- Tool directory extends member submissions with ingested public directory metadata.
ALTER TABLE "Tool" ALTER COLUMN "category" TYPE TEXT USING "category"::TEXT;
DROP TYPE "ToolCategory";
ALTER TABLE "Tool" ALTER COLUMN "submitterId" DROP NOT NULL;

ALTER TABLE "Tool"
  ADD COLUMN "summary" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "source" TEXT NOT NULL DEFAULT 'community',
  ADD COLUMN "sourceId" TEXT,
  ADD COLUMN "sourceSlug" TEXT,
  ADD COLUMN "sourceUrl" TEXT,
  ADD COLUMN "sourceRefUrl" TEXT,
  ADD COLUMN "sourceWebsiteUrl" TEXT,
  ADD COLUMN "domain" TEXT,
  ADD COLUMN "company" TEXT,
  ADD COLUMN "companySlug" TEXT,
  ADD COLUMN "companyCountry" TEXT,
  ADD COLUMN "task" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "taskSlug" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "taskPath" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "sourceTags" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "pricingModel" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "pricingStartingPrice" DOUBLE PRECISION,
  ADD COLUMN "pricingBillingFrequency" TEXT,
  ADD COLUMN "pricingPriceStr" TEXT,
  ADD COLUMN "hasApi" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "openSource" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "agentic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "mcp" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "local" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "noSignup" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "platforms" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "rating" DOUBLE PRECISION,
  ADD COLUMN "ratingCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "ratingScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "popularity" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "featured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sota" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "releaseVersion" TEXT,
  ADD COLUMN "versionReleasedAt" TIMESTAMP(3),
  ADD COLUMN "launchDate" TIMESTAMP(3),
  ADD COLUMN "country" TEXT,
  ADD COLUMN "availability" TEXT,
  ADD COLUMN "language" TEXT,
  ADD COLUMN "deal" JSONB,
  ADD COLUMN "sourceUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "detailFetchedAt" TIMESTAMP(3),
  ADD COLUMN "sourcePayload" JSONB,
  ADD COLUMN "searchText" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "sourceRank" INTEGER,
  ADD COLUMN "saveCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "Tool_source_sourceId_key" ON "Tool"("source", "sourceId");
CREATE INDEX "Tool_status_category_idx" ON "Tool"("status", "category");
CREATE INDEX "Tool_status_taskSlug_idx" ON "Tool"("status", "taskSlug");
CREATE INDEX "Tool_status_ratingScore_idx" ON "Tool"("status", "ratingScore");
CREATE INDEX "Tool_status_popularity_idx" ON "Tool"("status", "popularity");
CREATE INDEX "Tool_status_source_idx" ON "Tool"("status", "source");

CREATE TABLE "ToolFeature" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'taaft',
    "sourceId" INTEGER,
    "toolsCount" INTEGER NOT NULL DEFAULT 0,
    "modelsCount" INTEGER NOT NULL DEFAULT 0,
    "canonicalUrl" TEXT,
    "url" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "sourceOffset" INTEGER NOT NULL DEFAULT 0,
    "sourceComplete" BOOLEAN NOT NULL DEFAULT false,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ToolFeature_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ToolFeature_slug_key" ON "ToolFeature"("slug");
CREATE UNIQUE INDEX "ToolFeature_sourceId_key" ON "ToolFeature"("sourceId");
CREATE INDEX "ToolFeature_sortOrder_idx" ON "ToolFeature"("sortOrder");

CREATE TABLE "ToolFeatureLink" (
    "toolId" TEXT NOT NULL,
    "featureId" INTEGER NOT NULL,
    CONSTRAINT "ToolFeatureLink_pkey" PRIMARY KEY ("toolId", "featureId")
);

CREATE INDEX "ToolFeatureLink_featureId_toolId_idx" ON "ToolFeatureLink"("featureId", "toolId");

CREATE TABLE "ToolSave" (
    "toolId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ToolSave_pkey" PRIMARY KEY ("toolId", "userId")
);

CREATE INDEX "ToolSave_userId_idx" ON "ToolSave"("userId");

CREATE TABLE "ToolSyncRun" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'taaft',
    "status" TEXT NOT NULL DEFAULT 'running',
    "trigger" TEXT NOT NULL DEFAULT 'cli',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "requests" INTEGER NOT NULL DEFAULT 0,
    "featuresSynced" INTEGER NOT NULL DEFAULT 0,
    "toolsSeen" INTEGER NOT NULL DEFAULT 0,
    "toolsCreated" INTEGER NOT NULL DEFAULT 0,
    "toolsUpdated" INTEGER NOT NULL DEFAULT 0,
    "toolsUnchanged" INTEGER NOT NULL DEFAULT 0,
    "errors" INTEGER NOT NULL DEFAULT 0,
    "quotaMinute" JSONB,
    "quotaDay" JSONB,
    "cursor" JSONB,
    "message" TEXT,
    "error" TEXT,
    CONSTRAINT "ToolSyncRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ToolSyncRun_source_startedAt_idx" ON "ToolSyncRun"("source", "startedAt");

ALTER TABLE "ToolFeatureLink" ADD CONSTRAINT "ToolFeatureLink_toolId_fkey" FOREIGN KEY ("toolId") REFERENCES "Tool"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ToolFeatureLink" ADD CONSTRAINT "ToolFeatureLink_featureId_fkey" FOREIGN KEY ("featureId") REFERENCES "ToolFeature"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ToolSave" ADD CONSTRAINT "ToolSave_toolId_fkey" FOREIGN KEY ("toolId") REFERENCES "Tool"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ToolSave" ADD CONSTRAINT "ToolSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "Role" SET "permissions" = "permissions" || '["tools.sync"]'::jsonb
  WHERE "key" IN ('super_admin', 'admin') AND NOT ("permissions" @> '["tools.sync"]'::jsonb);
