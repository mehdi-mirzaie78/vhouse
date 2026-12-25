-- CreateTable
CREATE TABLE "AiEntry" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "company" TEXT NOT NULL DEFAULT '',
    "rank" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "data" JSONB NOT NULL DEFAULT '{}',
    "searchText" TEXT NOT NULL DEFAULT '',
    "contentHash" TEXT NOT NULL DEFAULT '',
    "publishedAt" TIMESTAMP(3),
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiEntry_kind_slug_key" ON "AiEntry"("kind", "slug");
CREATE INDEX "AiEntry_kind_rank_idx" ON "AiEntry"("kind", "rank");
CREATE INDEX "AiEntry_kind_publishedAt_idx" ON "AiEntry"("kind", "publishedAt");
CREATE INDEX "AiEntry_kind_category_idx" ON "AiEntry"("kind", "category");
CREATE INDEX "AiEntry_kind_company_idx" ON "AiEntry"("kind", "company");
CREATE INDEX "AiEntry_source_kind_idx" ON "AiEntry"("source", "kind");
