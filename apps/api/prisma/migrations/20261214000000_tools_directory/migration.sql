-- CreateEnum
CREATE TYPE "ToolCategory" AS ENUM ('ide', 'ide_plugin', 'cli', 'app_builder', 'agent', 'code_review', 'other');

-- CreateTable
CREATE TABLE "Tool" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "website" TEXT NOT NULL,
    "category" "ToolCategory" NOT NULL,
    "tags" JSONB NOT NULL DEFAULT '[]',
    "pricing" TEXT NOT NULL,
    "worksFromIran" TEXT NOT NULL DEFAULT 'unknown',
    "iranPayment" TEXT NOT NULL DEFAULT 'unknown',
    "persianSupport" TEXT NOT NULL DEFAULT 'unknown',
    "catalogId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "voteCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submitterId" TEXT NOT NULL,

    CONSTRAINT "Tool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolVote" (
    "toolId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "ToolVote_pkey" PRIMARY KEY ("toolId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tool_slug_key" ON "Tool"("slug");

-- CreateIndex
CREATE INDEX "Tool_status_createdAt_id_idx" ON "Tool"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Tool_status_voteCount_createdAt_id_idx" ON "Tool"("status", "voteCount", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Tool_submitterId_idx" ON "Tool"("submitterId");

-- CreateIndex
CREATE INDEX "ToolVote_userId_idx" ON "ToolVote"("userId");

-- AddForeignKey
ALTER TABLE "Tool" ADD CONSTRAINT "Tool_submitterId_fkey" FOREIGN KEY ("submitterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolVote" ADD CONSTRAINT "ToolVote_toolId_fkey" FOREIGN KEY ("toolId") REFERENCES "Tool"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolVote" ADD CONSTRAINT "ToolVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Existing system roles keep their stored permissions (ensureSystemRoles only seeds new rows),
-- so add the tools permissions to the roles that already exist. Each statement is a no-op on
-- fresh databases where the roles do not exist yet, and when the permission is already present.
UPDATE "Role" SET "permissions" = "permissions" || '["tools.read","tools.create","tools.moderate"]'::jsonb
  WHERE "key" = 'admin' AND NOT ("permissions" @> '["tools.moderate"]'::jsonb);

UPDATE "Role" SET "permissions" = "permissions" || '["tools.read"]'::jsonb
  WHERE "key" IN ('editor', 'viewer') AND NOT ("permissions" @> '["tools.read"]'::jsonb);
