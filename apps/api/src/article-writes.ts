import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { z } from 'zod';
import { recordSelfApproval } from './blog-review';
import { Database, isConflict, makerSelect } from './database';
import { Prisma, type Article } from './generated/prisma/client';
import type { articleInput } from './hub';
import { queuePublishedArticle } from './integrations';

// Staff-only display flags do not invalidate a review of the author's writing.
export function blogVersion(previous: Article, changes: Partial<Article>) {
  if (previous.kind !== 'blog' && changes.kind !== 'blog') return {};
  const keys = ['kind', 'slug', 'title', 'summary', 'body', 'projectSlug', 'published'] as const;
  if (!keys.some(key => changes[key] !== undefined && previous[key] !== changes[key])) return {};
  return {
    contentVersion: { increment: 1 },
    ...(!previous.publishedAt && changes.published && { publishedAt: previous.published ? previous.createdAt : new Date() }),
  };
}

async function versionForSave(
  tx: Prisma.TransactionClient, previous: Article, data: z.infer<typeof articleInput>, selfPublish: boolean,
) {
  const version = blogVersion(previous, data);
  if (!selfPublish || 'contentVersion' in version) return version;

  // An unchanged legacy blog might never have been explicitly approved.
  const recorded = await tx.blogSubmission.findFirst({
    where: {
      articleId: previous.id, reviewerId: previous.authorId, status: 'approved',
      baseVersion: previous.contentVersion - 1,
    },
    select: { id: true },
  });
  return recorded ? {} : {
    contentVersion: { increment: 1 }, publishedAt: previous.publishedAt ?? previous.createdAt,
  };
}

export async function saveArticleBySlug(
  db: Database, authorId: string, data: z.infer<typeof articleInput>,
  { canUpdate, selfPublish = false }: { canUpdate: boolean; selfPublish?: boolean },
) {
  try {
    return await db.$transaction(async tx => {
      if (data.projectSlug && !await tx.project.findUnique({ where: { slug: data.projectSlug }, select: { id: true } })) {
        throw new BadRequestException('Linked product not found.');
      }
      const previous = canUpdate ? await tx.article.findUnique({ where: { slug: data.slug } }) : null;
      if (selfPublish && previous && (previous.authorId !== authorId || previous.kind !== 'blog')) {
        throw new ForbiddenException();
      }
      const include = { author: { select: makerSelect } };
      const publication = data.kind === 'blog' && data.published ? { publishedAt: new Date(), contentVersion: 1 } : {};
      // A concurrent insert must never turn a create into an overwrite.
      const article = previous
        ? await tx.article.update({
            where: { id: previous.id, contentVersion: previous.contentVersion },
            data: { ...data, ...await versionForSave(tx, previous, data, selfPublish) }, include,
          })
        : await tx.article.create({ data: { ...data, ...publication, authorId }, include });
      if (selfPublish && article.contentVersion !== previous?.contentVersion) {
        await recordSelfApproval(tx, article, previous?.contentVersion ?? 0);
      }
      if (!previous?.published) await queuePublishedArticle(tx, article);
      return article;
    });
  } catch (error) {
    if (!canUpdate && isConflict(error)) throw new ForbiddenException('مجوز لازم برای ویرایش مقاله موجود را ندارید.');
    if (isConflict(error) || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025')) {
      throw new ConflictException('The article changed.');
    }
    throw error;
  }
}
