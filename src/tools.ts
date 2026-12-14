import { Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, Post, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { Auth } from "./auth";
import { Database, isConflict } from "./database";
import { Prisma, ToolCategory } from "./generated/prisma/client";
import { RbacService } from "./rbac";
import { read, voteInput } from "./validation";

export const toolCategory = z.enum(ToolCategory);
const toolTag = z.enum(["multiple_models", "free", "desktop", "web", "open_source", "self_hosted", "tab_completion"]);
const toolPricing = z.enum(["free", "freemium", "paid", "open_source"]);
const iranAnswer = z.enum(["yes", "no", "unknown"]);
export const toolStatus = z.enum(["pending", "approved", "rejected"]);
const toolSort = z.enum(["top", "used", "new"]);
const toolSlug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const catalogHarnessId = z.string().trim().max(120).regex(/^harness\/[a-z0-9][a-z0-9._-]{0,79}$/);
const webLink = z.string().trim().max(2048).refine((value) => {
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}, "Enter a full HTTP or HTTPS link.");

export const toolInput = z.object({
  name: z.string().trim().min(2).max(60),
  tagline: z.string().trim().min(8).max(140),
  description: z.string().trim().min(20).max(2000),
  website: webLink,
  category: toolCategory,
  tags: z.array(toolTag).max(7).transform((items) => [...new Set(items)]).default([]),
  pricing: toolPricing,
  worksFromIran: iranAnswer.default("unknown"),
  iranPayment: iranAnswer.default("unknown"),
  persianSupport: iranAnswer.default("unknown"),
  catalogId: catalogHarnessId.or(z.literal("")).default(""),
});

// Names compare case-insensitively without spaces or punctuation, so "Claude Code" and "claude-code" match.
function normalizedName(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

// Many tools live on shared hosts (a GitHub repo, a marketplace page), so those compare by
// owner/name path; every other website compares by host.
const sharedHosts = new Set([
  "github.com", "gitlab.com", "bitbucket.org", "codeberg.org", "huggingface.co", "npmjs.com",
  "pypi.org", "marketplace.visualstudio.com", "plugins.jetbrains.com", "chromewebstore.google.com",
]);

function websiteKey(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (!sharedHosts.has(host)) return host;
    const path = url.pathname.toLowerCase().split("/").filter(Boolean).slice(0, 2).join("/");
    return path ? `${host}/${path}` : "";
  } catch {
    return "";
  }
}

function slugBase(name: string) {
  const slug = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/, "");
  return slug || "tool";
}

async function uniqueSlug(database: Database, base: string) {
  let slug = base;
  for (let suffix = 2; await database.tool.findUnique({ where: { slug }, select: { id: true } }); suffix += 1) {
    slug = `${base}-${suffix}`;
  }
  return slug;
}

function tagList(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function newestFirst(a: { createdAt: Date; slug: string }, b: { createdAt: Date; slug: string }) {
  return b.createdAt.getTime() - a.createdAt.getTime() || a.slug.localeCompare(b.slug);
}

function toolSummarySelect(userId?: string) {
  return {
    slug: true,
    name: true,
    tagline: true,
    category: true,
    tags: true,
    pricing: true,
    worksFromIran: true,
    iranPayment: true,
    persianSupport: true,
    catalogId: true,
    createdAt: true,
    voteCount: true,
    votes: { where: { userId: userId ?? "" }, select: { userId: true } },
  } satisfies Prisma.ToolSelect;
}

function formatTool<T extends { voteCount: number; votes: unknown[]; tags: unknown }>({ voteCount, votes, tags, ...tool }: T) {
  return { ...tool, tags: tagList(tags), votes: voteCount, voted: votes.length > 0 };
}

type ProjectUse = { slug: string; name: string; tagline: string };

function stackCatalogIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const id = (item as { id?: unknown } | null)?.id;
    return typeof id === "string" ? [id] : [];
  });
}

// Maps each AI catalog id to the projects whose aiStack includes it, newest project first.
async function projectsByCatalogId(database: Database) {
  const projects = await database.project.findMany({
    select: { slug: true, name: true, tagline: true, aiStack: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const usage = new Map<string, ProjectUse[]>();
  for (const { aiStack, ...project } of projects) {
    for (const catalogId of new Set(stackCatalogIds(aiStack))) {
      const uses = usage.get(catalogId) ?? [];
      uses.push(project);
      usage.set(catalogId, uses);
    }
  }
  return usage;
}

@Controller("tools")
export class ToolsController {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(Auth) private readonly auth: Auth,
    @Inject(RbacService) private readonly rbac: RbacService,
  ) {}

  @Get()
  async list(
    @Req() request: Request,
    @Query("q") rawQuery?: string,
    @Query("category") rawCategory?: string,
    @Query("tag") rawTag?: string,
    @Query("sort") rawSort?: string,
  ) {
    const query = read(z.string().trim().max(80).default(""), rawQuery).toLowerCase();
    const category = read(toolCategory.optional(), rawCategory);
    const tag = read(toolTag.optional(), rawTag);
    const sort = read(toolSort.default("top"), rawSort);

    const user = await this.auth.current(request);
    const [rows, usage] = await Promise.all([
      this.database.tool.findMany({
        where: { status: "approved", ...(category ? { category } : {}) },
        select: toolSummarySelect(user?.id),
      }),
      projectsByCatalogId(this.database),
    ]);

    const items = rows
      .map((row) => ({
        ...formatTool(row),
        usedBy: row.catalogId ? (usage.get(row.catalogId)?.length ?? 0) : 0,
      }))
      .filter((item) => !tag || item.tags.includes(tag))
      .filter((item) => !query || item.name.toLowerCase().includes(query) || item.tagline.toLowerCase().includes(query));

    items.sort((a, b) => {
      if (sort === "used") return b.usedBy - a.usedBy || b.votes - a.votes || newestFirst(a, b);
      if (sort === "top") return b.votes - a.votes || newestFirst(a, b);
      return newestFirst(a, b);
    });
    return { items };
  }

  @Get(":slug")
  async one(@Param("slug") rawSlug: string, @Req() request: Request) {
    if (!toolSlug.safeParse(rawSlug).success) throw new NotFoundException("Tool not found.");
    const user = await this.auth.current(request);
    const row = await this.database.tool.findUnique({
      where: { slug: rawSlug },
      select: {
        ...toolSummarySelect(user?.id),
        description: true,
        website: true,
        status: true,
        submitterId: true,
      },
    });
    if (!row) throw new NotFoundException("Tool not found.");
    const { submitterId, ...tool } = row;
    if (tool.status !== "approved" && !(await this.canReview(user?.id, submitterId))) {
      throw new NotFoundException("Tool not found.");
    }

    const usage = tool.catalogId ? ((await projectsByCatalogId(this.database)).get(tool.catalogId) ?? []) : [];
    return { ...formatTool(tool), usedBy: usage.length, projects: usage.slice(0, 6) };
  }

  @Post()
  async create(@Body() body: unknown, @Req() request: Request) {
    const user = await this.auth.require(request);
    const data = read(toolInput, body);
    const key = normalizedName(data.name);
    const site = websiteKey(data.website);
    const existing = await this.database.tool.findMany({ select: { slug: true, name: true, website: true } });
    const duplicate = existing.find((tool) => normalizedName(tool.name) === key || (site !== "" && websiteKey(tool.website) === site));
    if (duplicate) {
      throw new ConflictException({ message: "This tool is already listed or waiting for review.", slug: duplicate.slug });
    }

    const slug = await uniqueSlug(this.database, slugBase(data.name));
    try {
      return await this.database.tool.create({
        data: { ...data, slug, catalogId: data.catalogId || null, status: "pending", submitterId: user.id },
        select: { slug: true, status: true },
      });
    } catch (error) {
      if (isConflict(error)) throw new ConflictException("This tool is already listed or waiting for review.");
      throw error;
    }
  }

  @Put(":slug/vote")
  async vote(@Param("slug") rawSlug: string, @Body() body: unknown, @Req() request: Request) {
    const user = await this.auth.require(request);
    const { voted } = read(voteInput, body);
    const tool = toolSlug.safeParse(rawSlug).success
      ? await this.database.tool.findUnique({ where: { slug: rawSlug }, select: { id: true, status: true } })
      : null;
    if (!tool || tool.status !== "approved") throw new NotFoundException("Tool not found.");
    const toolId = tool.id;
    const key = { toolId, userId: user.id };

    try {
      return await this.database.$transaction(async (tx) => {
        // Acquire the tool write lock before reading vote state on either database.
        const current = await tx.tool.update({
          where: { id: toolId },
          data: { voteCount: { increment: 0 } },
          select: { voteCount: true },
        });
        const existing = await tx.toolVote.findUnique({
          where: { toolId_userId: key },
          select: { userId: true },
        });
        if (Boolean(existing) === voted) return { voted, votes: current.voteCount };

        if (voted) await tx.toolVote.create({ data: key });
        else await tx.toolVote.delete({ where: { toolId_userId: key } });

        const updated = await tx.tool.update({
          where: { id: toolId },
          data: { voteCount: { increment: voted ? 1 : -1 } },
          select: { voteCount: true },
        });
        return { voted, votes: updated.voteCount };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new NotFoundException("Tool not found.");
      }
      throw error;
    }
  }

  // Pending and rejected tools are visible to their submitter and to members who can moderate tools.
  private async canReview(userId: string | undefined, submitterId: string) {
    if (!userId) return false;
    if (userId === submitterId) return true;
    const access = await this.rbac.getUserAccess(userId);
    return this.rbac.hasPermission(access, "tools.moderate");
  }
}
