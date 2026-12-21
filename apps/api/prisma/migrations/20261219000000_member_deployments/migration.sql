-- CreateTable
CREATE TABLE "DeploymentConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "encryptedTokens" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "refreshOwner" TEXT,
    "refreshUntil" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeploymentConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeploymentOAuthState" (
    "stateHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "encryptedVerifier" TEXT NOT NULL,
    "returnPath" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeploymentOAuthState_pkey" PRIMARY KEY ("stateHash")
);

-- CreateTable
CREATE TABLE "DeploymentTarget" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "repository" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "hostingAccountId" TEXT NOT NULL,
    "encryptedConfig" TEXT NOT NULL,
    "remote" JSONB NOT NULL,
    "activeRunId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeploymentTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeploymentRun" (
    "id" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "externalId" TEXT,
    "url" TEXT,
    "errorCode" TEXT,
    "leaseOwner" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "nextPollAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pollFailures" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "DeploymentRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeploymentConnection_userId_provider_key" ON "DeploymentConnection"("userId", "provider");

-- CreateIndex
CREATE INDEX "DeploymentOAuthState_expiresAt_idx" ON "DeploymentOAuthState"("expiresAt");

-- CreateIndex
CREATE INDEX "DeploymentOAuthState_userId_provider_idx" ON "DeploymentOAuthState"("userId", "provider");

-- CreateIndex
CREATE INDEX "DeploymentTarget_userId_projectId_createdAt_idx" ON "DeploymentTarget"("userId", "projectId", "createdAt");

-- CreateIndex
CREATE INDEX "DeploymentRun_status_nextPollAt_leaseUntil_idx" ON "DeploymentRun"("status", "nextPollAt", "leaseUntil");

-- CreateIndex
CREATE INDEX "DeploymentRun_targetId_createdAt_idx" ON "DeploymentRun"("targetId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DeploymentRun_targetId_requestKey_key" ON "DeploymentRun"("targetId", "requestKey");

-- AddForeignKey
ALTER TABLE "DeploymentConnection" ADD CONSTRAINT "DeploymentConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentOAuthState" ADD CONSTRAINT "DeploymentOAuthState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentTarget" ADD CONSTRAINT "DeploymentTarget_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentTarget" ADD CONSTRAINT "DeploymentTarget_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentRun" ADD CONSTRAINT "DeploymentRun_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "DeploymentTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
