import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { decryptSecret } from '../secrets';
import { targetConfig } from './contracts';
import { Database } from '../database';

export const deploymentReview = z.object({
  projectId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  targetIds: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)).min(1).max(5).refine(ids => new Set(ids).size === ids.length),
});
export async function reviewServices(db: Database, userId: string, raw: unknown) {
  const parsed = deploymentReview.safeParse(raw);
  if (!parsed.success) throw new BadRequestException('Choose between one and five deployment services.');
  const { projectId, targetIds } = parsed.data;
  const targets = await db.deploymentTarget.findMany({ where: { id: { in: targetIds }, projectId, userId,
    project: { OR: [{ makerId: userId }, { coOwners: { some: { id: userId } } }] } },
    select: { id: true, name: true, repository: true, branch: true, provider: true, activeRunId: true, hostingAccountId: true, encryptedConfig: true } });
  if (targets.length !== targetIds.length) throw new NotFoundException('Deployment service not found.');
  const roles = targets.map(target => targetConfig.parse(JSON.parse(decryptSecret(target.encryptedConfig))).serviceRole);
  if (!roles.includes('fullstack') && !(roles.includes('web') && roles.includes('api'))) {
    throw new BadRequestException('Select a full-stack application, or both the web and API services. A frontend alone is not a full-stack deployment.');
  }
  for (const target of targets) {
    const connection = await db.deploymentConnection.findUnique({ where: { userId_provider: { userId, provider: target.provider } }, select: { externalId: true } });
    if (!connection || connection.externalId !== target.hostingAccountId) throw new ConflictException('Reconnect the original hosting account before deploying.');
  }
  return targets.map(({ encryptedConfig, ...target }) => target);
}

// Called inside the same transaction that confirms the agent draft. All jobs
// and locks commit together, so a failed multi-service review starts nothing.
export async function enqueueReviewedDeployment(db: Database, userId: string, raw: unknown, draftId: string) {
  const input = deploymentReview.parse(raw);
  await db.$executeRaw`UPDATE "User" SET "id" = "id" WHERE "id" = ${userId}`;
  const targets = await reviewServices(db, userId, input);
  const active = await db.deploymentRun.count({ where: { target: { userId }, status: { in: ['queued', 'submitting', 'building'] } } });
  if (active + targets.length > 5 || targets.some(t => t.activeRunId)) throw new ConflictException('Wait for active deployments to finish.');
  const runs = [];
  for (const target of targets) {
    const runId = randomUUID();
    const locked = await db.deploymentTarget.updateMany({ where: { id: target.id, activeRunId: null }, data: { activeRunId: runId } });
    if (!locked.count) throw new ConflictException('A deployment is already active.');
    runs.push(await db.deploymentRun.create({ data: { id: runId, targetId: target.id, requestKey: `review:${draftId}` }, select: { id: true, targetId: true, status: true } }));
  }
  return { url: `/deployments?project=${encodeURIComponent(input.projectId)}`, runs };
}
