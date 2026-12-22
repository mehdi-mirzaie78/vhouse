CREATE TABLE "DeploymentRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "projectId" TEXT,
  "requestKey" TEXT NOT NULL,
  "inputHash" TEXT NOT NULL,
  "encryptedInput" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "question" TEXT,
  "url" TEXT,
  "errorCode" TEXT,
  "agentClientId" TEXT,
  "runIds" JSONB NOT NULL DEFAULT '[]',
  "leaseUntil" TIMESTAMP(3),
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DeploymentRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "DeploymentRequest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "DeploymentRequest_userId_requestKey_key" ON "DeploymentRequest"("userId", "requestKey");
CREATE INDEX "DeploymentRequest_status_createdAt_idx" ON "DeploymentRequest"("status", "createdAt");
CREATE INDEX "DeploymentRequest_userId_createdAt_idx" ON "DeploymentRequest"("userId", "createdAt");
