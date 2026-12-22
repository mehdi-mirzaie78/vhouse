import { ArgumentsHost, BadRequestException, Body, Catch, Controller, Delete, ExceptionFilter, Get, Inject, Param, Post, Query, Req, Res, UseFilters } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { AgentActions } from "../agent-actions";
import { Auth } from "../auth";
import { connectionProvider, hostProvider, repositoryName, branchName } from "./contracts";
import { DeploymentConnections } from "./connections";
import { HostingError } from "./http";
import { DeploymentsService } from "./service";

import { DeploymentRequests } from "./requests";
import { inspectRepository } from "./inspect";

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new BadRequestException("Invalid deployment request.");
  return parsed.data;
}
const page = (value: unknown) => parse(z.coerce.number().int().min(1).max(100).default(1), value);

@Catch(HostingError)
class HostingExceptionFilter implements ExceptionFilter {
  catch(error: HostingError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status = error.code === "reconnect_required" ? 409 : error.code === "provider_rate_limited" ? 429 : 502;
    if (error.retryAfter) response.setHeader("Retry-After", error.retryAfter);
    response.status(status).json({ statusCode: status, message: "The hosting service could not complete this request. Check the connection and try again.", code: error.code });
  }
}

@Controller("deployments")
@UseFilters(HostingExceptionFilter)
export class DeploymentsController {
  constructor(@Inject(Auth) readonly auth: Auth, @Inject(DeploymentConnections) readonly connections: DeploymentConnections, @Inject(DeploymentsService) readonly service: DeploymentsService, @Inject(AgentActions) readonly actions: AgentActions, @Inject(DeploymentRequests) readonly requests: DeploymentRequests) {}
  @Get()
  async overview(@Req() req: Request) { return this.service.overview((await this.auth.require(req)).id); }

  @Get("requests")
  async requestsList(@Req() req: Request) { return this.requests.list((await this.auth.require(req)).id); }
  @Post("requests")
  async requestCreate(@Req() req: Request, @Body() body: unknown) { return this.requests.create((await this.auth.require(req)).id, body); }
  @Post("requests/:id/answer")
  async requestAnswer(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) { return this.requests.answer((await this.auth.require(req)).id, id, body); }
  @Delete("requests/:id")
  async requestCancel(@Req() req: Request, @Param("id") id: string) { return this.requests.cancel((await this.auth.require(req)).id, id); }

  @Post("connections/:provider/authorize")
  authorize(@Req() req: Request, @Param("provider") provider: string, @Body() body: unknown) {
    const input = parse(z.object({ project: z.string().regex(/^[A-Za-z0-9_-]+$/).max(128).optional(), locale: z.enum(["en", "fa"]).default("fa") }), body);
    return this.connections.authorize(parse(connectionProvider, provider), req, input.project, input.locale);
  }
  @Get("oauth/:provider/callback")
  async callback(@Req() req: Request, @Res() res: Response, @Param("provider") provider: string) {
    return res.redirect(303, await this.connections.complete(parse(connectionProvider, provider), req));
  }
  @Delete("connections/:provider")
  async disconnect(@Req() req: Request, @Param("provider") provider: string) { return this.connections.disconnect((await this.auth.require(req)).id, parse(connectionProvider, provider)); }

  @Get("github/installations")
  async installations(@Req() req: Request, @Query("page") p?: string) { return this.connections.installations((await this.auth.require(req)).id, page(p)); }
  @Get("github/repositories")
  async repositories(@Req() req: Request, @Query("installationId") installationId: string, @Query("page") p?: string) {
    return this.connections.repositories((await this.auth.require(req)).id, parse(z.coerce.number().int().positive(), installationId), page(p));
  }
  @Get("github/branches")
  async branches(@Req() req: Request, @Query("repository") repository: string, @Query("page") p?: string) {
    return this.connections.branches((await this.auth.require(req)).id, parse(repositoryName, repository), page(p));
  }
  @Get("destinations/:provider")
  async destinations(@Req() req: Request, @Param("provider") provider: string, @Query("accountId") account?: string, @Query("page") p?: string) {
    return this.service.destinations((await this.auth.require(req)).id, parse(hostProvider, provider), account ? parse(z.string().regex(/^[a-f0-9]{32}$/), account) : undefined, page(p));
  }
  @Get("inspect")
  async inspect(@Req() req: Request, @Query("repository") repository: string, @Query("branch") branch: string) {
    return inspectRepository(this.connections, (await this.auth.require(req)).id, parse(repositoryName, repository), parse(branchName, branch));
  }
  @Post("review")
  async review(@Req() req: Request, @Body() body: unknown) {
    const user = await this.auth.require(req);
    const input = parse(z.object({ projectId: z.string(), targetIds: z.array(z.string()), requestKey: z.string().uuid() }), body);
    return this.actions.prepare(user.id, "vhouse-deployment-ui", "deployment", { projectId: input.projectId, targetIds: input.targetIds }, input.requestKey);
  }
  @Post("targets")
  async target(@Req() req: Request, @Body() body: unknown) { return this.service.add((await this.auth.require(req)).id, body); }
  @Delete("targets/:id")
  async remove(@Req() req: Request, @Param("id") id: string) { return this.service.remove((await this.auth.require(req)).id, id); }
  @Post("targets/:id/deploy")
  async deploy(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const input = parse(z.object({ requestKey: z.string().uuid() }), body);
    return this.service.enqueue((await this.auth.require(req)).id, id, input.requestKey);
  }
  @Get("runs/:id/logs")
  async logs(@Req() req: Request, @Param("id") id: string) { return this.service.logs((await this.auth.require(req)).id, id); }
}
