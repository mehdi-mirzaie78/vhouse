"use client";

import { useEffect, useRef, useState, type FormEvent, type ComponentProps } from "react";
import { Cloud, Github, Rocket, ArrowUpRight, RefreshCw, Unplug, Terminal } from "lucide-react";
import { api } from "../../lib/api";
import { useLocale, useTranslator } from "../ui/locale-provider";
import Link from "../ui/locale-link";
import { FilterSelect } from "../ui/select";
import { LoadingIndicator } from "../ui/loading-indicator";
import { isApiStatus, LoadError, Page, Status, useResource } from "./shared";
import css from "./deployments.module.css";

type Host = "railway" | "cloudflare";
type Provider = Host | "github";
type Run = { id: string; status: string; url: string | null; errorCode: string | null; createdAt: string };
type Target = { id: string; projectId: string; name: string; provider: Host; repository: string; branch: string; activeRunId: string | null; runs: Run[] };
type Overview = {
  connections: Array<{ provider: Provider; configured: boolean; connection: { label: string } | null; installUrl: string | null }>;
  projects: Array<{ id: string; name: string; slug: string; repositoryUrl: string | null }>;
  targets: Target[];
};
type Repo = { id: number; fullName: string; defaultBranch: string; installationId: number };
type Named = { id: string; name: string };
type RailwayProject = Named & { environments: Named[] };
const providerName = { github: "GitHub", railway: "Railway", cloudflare: "Cloudflare" };
const statusNames: Record<string, string> = { queued: "Queued", submitting: "Preparing deployment", building: "Building", succeeded: "Live", failed: "Failed", needs_attention: "Needs attention" };
const failureNames: Record<string, string> = {
  reconnect_required: "Reconnect your hosting account to continue.",
  provider_permission_required: "Your hosting account needs permission to access this resource.",
  hosting_account_changed: "Reconnect the original hosting account for this service.",
  worker_name_in_use: "That Worker name is already in use. Choose a new name.",
  submission_uncertain: "Check the hosting dashboard before deploying again. The previous request may have been accepted.",
  build_failed: "The build failed. Open the logs to see what happened.",
  provider_rate_limited: "The hosting service is busy. Wait a little and try again.",
  different_account_connected: "Disconnect the previous account before connecting a different one.",
  deployment_in_progress: "Wait for active deployments to finish before reconnecting.",
};
function failureName(code: string) { return Object.hasOwn(failureNames, code) ? failureNames[code] : undefined; }
function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "payload" in error) {
    const payload = error.payload as { code?: string } | undefined;
    if (payload?.code && failureName(payload.code)) return failureName(payload.code)!;
  }
  return error instanceof Error ? error.message : "Could not complete the deployment request. Try again.";
}

export function Deployments({ initialProject, connectionResult }: { initialProject: string; connectionResult: string }) {
  const t = useTranslator();
  const locale = useLocale();
  const [data, setData] = useState<Overview>();
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [logRun, setLogRun] = useState("");
  const requestKeys = useRef(new Map<string, string>());
  const hasActive = data?.targets.some(target => target.activeRunId) ?? false;
  useEffect(() => {
    const controller = new AbortController();
    api<Overview>("/deployments", { signal: controller.signal }).then(value => {
      if (controller.signal.aborted) return;
      setData(value); setError(undefined);
      setProjectId(current => current || value.projects.find(project => project.slug === initialProject || project.id === initialProject)?.id || value.projects[0]?.id || "");
    }, reason => { if (!controller.signal.aborted) setError(reason); });
    return () => controller.abort();
  }, [attempt, initialProject]);
  useEffect(() => {
    if (!hasActive) return;
    const timer = setInterval(() => { if (!document.hidden) setAttempt(value => value + 1); }, 15_000);
    return () => clearInterval(timer);
  }, [hasActive]);
  async function act(key: string, operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(key); setMessage("");
    try { await operation(); setAttempt(value => value + 1); }
    catch (reason) { setMessage(errorMessage(reason)); }
    finally { setBusy(""); }
  }
  async function connect(provider: Provider) {
    await act(provider, async () => {
      const { url } = await api<{ url: string }>(`/deployments/connections/${provider}/authorize`, { method: "POST", body: JSON.stringify({ project: projectId || undefined, locale }) });
      window.location.assign(url);
    });
  }
  function deploy(target: Target) {
    let requestKey = requestKeys.current.get(target.id);
    if (!requestKey) { requestKey = crypto.randomUUID(); requestKeys.current.set(target.id, requestKey); }
    void act(target.id, async () => {
      await api(`/deployments/targets/${target.id}/deploy`, { method: "POST", body: JSON.stringify({ requestKey }) });
      requestKeys.current.delete(target.id);
    });
  }
  const selectedProject = data?.projects.find(project => project.id === projectId);
  return <Page wide title={t("Deployments")} description={t("Your code. Your hosting account. Deploy from V-House.")} icon={<Rocket aria-hidden size={28} />}>
    {isApiStatus(error, 401) ? <Status><Link href="/login?next=%2Fdeployments">{t("Sign in to manage deployments.")}</Link></Status> : !data ? error ? <LoadError onRetry={() => setAttempt(v => v + 1)}>{t("Could not load deployments.")}</LoadError> : <LoadingIndicator label={t("Loading deployments…")} /> : <>
      {connectionResult && <Status error={connectionResult !== "connected"}>{t(connectionResult === "connected" ? "Account connected. You can now configure a deployment." : connectionResult === "cancelled" ? "Connection cancelled. Your existing connections are unchanged." : failureName(connectionResult) || "Could not connect the account. Start again from V-House.")}</Status>}
      {message && <Status error>{t(message)}</Status>}
      {error && <LoadError onRetry={() => setAttempt(v => v + 1)}>{t("Could not refresh deployments. Your form has been kept.")}</LoadError>}
      <section aria-labelledby="hosting-accounts" className={css.accountsSection}>
        <h2 id="hosting-accounts">{t("Connected accounts")}</h2>
        <p className={css.note}>{t("Applications run on your own hosting account. Usage limits and charges belong to that account.")}</p>
        <div className={css.accounts}>{data.connections.map(item => <article key={item.provider} className={css.account}>
          <div className={css.accountTitle}>{item.provider === "github" ? <Github aria-hidden size={22} /> : <Cloud aria-hidden size={22} />}<h3>{providerName[item.provider]}</h3></div>
          <p>{item.connection ? <bdi>{item.connection.label}</bdi> : t(item.configured ? "Not connected" : "Connection not enabled yet")}</p>
          <div className={css.actions}>
            <button type="button" className={`button ${!item.connection ? "primary" : ""}`} disabled={!item.configured || Boolean(busy)} onClick={() => void connect(item.provider)}>{t(item.connection ? "Reconnect" : "Connect account")}</button>
            {item.connection && <button className="button" type="button" disabled={Boolean(busy)} aria-label={t("Disconnect {provider}", { provider: providerName[item.provider] })} onClick={() => {
              if (window.confirm(t("Disconnect this account? Hosted applications will keep running."))) void act(item.provider, () => api(`/deployments/connections/${item.provider}`, { method: "DELETE" }));
            }}><Unplug aria-hidden size={16} /><span>{t("Disconnect")}</span></button>}
          </div>
          {item.provider === "github" && item.installUrl && <a href={item.installUrl} target="_blank" rel="noreferrer" className={css.providerLink}>{t("Choose repositories on GitHub")}<ArrowUpRight aria-hidden size={15} /></a>}
        </article>)}</div>
      </section>
      {data.projects.length ? <>
        <div className={css.projectSelect}><DeploymentSelect variant="field" label={t("Project")} value={projectId} onChange={setProjectId} options={data.projects.map(project => [project.id, project.name])} /></div>
        <div className={css.workspace}>
          <section aria-labelledby="new-service" className={css.setup}>
            <div className={css.sectionHeading}><span className={css.step}>01</span><div><h2 id="new-service">{t("Add a deployment service")}</h2><p>{t("Connect a repository to a hosting destination.")}</p></div></div>
            {data.connections.find(item => item.provider === "github")?.connection ? <DeploymentForm key={projectId} projectId={projectId} projectName={selectedProject?.name ?? ""} connections={data.connections} onAdded={() => setAttempt(v => v + 1)} /> : <Status>{t("Connect GitHub and grant access to the repositories you want to deploy.")}</Status>}
          </section>
          <section aria-labelledby="deployment-services" className={css.services}>
            <div className={css.sectionHeading}><span className={css.step}>02</span><div><h2 id="deployment-services">{t("Deployment services")}</h2><p>{t("Follow each service from source to a live URL.")}</p></div><button className="button" type="button" aria-label={t("Refresh deployments")} onClick={() => setAttempt(v => v + 1)}><RefreshCw aria-hidden size={16} /></button></div>
            {data.targets.filter(target => target.projectId === projectId).map(target => <article className={css.target} key={target.id}>
              <div className={css.targetHeading}><h3><bdi>{target.name}</bdi></h3><span>{providerName[target.provider]}</span></div>
              <p className={css.source} dir="ltr"><Github aria-hidden size={14} />{target.repository}<span> / </span>{target.branch}</p>
              <div className={css.actions}><button type="button" className="button primary" disabled={Boolean(target.activeRunId) || Boolean(busy)} onClick={() => deploy(target)}><Rocket aria-hidden size={16} />{t(target.activeRunId ? "Deployment in progress" : "Deploy")}</button>
              <button type="button" className="button" disabled={Boolean(target.activeRunId) || Boolean(busy)} onClick={() => {
                if (window.confirm(t("Remove this service from V-House? Its hosted application will keep running."))) void act(target.id, () => api(`/deployments/targets/${target.id}`, { method: "DELETE" }));
              }}>{t("Remove connection")}</button></div>
              {!target.runs.length && <p className={css.note}>{t("Ready to deploy. No hosting resources are created until you press Deploy.")}</p>}
              <ol className={css.history}>{target.runs.map(run => <li key={run.id}>
                <div className={css.runLine}><span className={css.badge} data-status={run.status}>{t(statusNames[run.status] ?? "Needs attention")}</span><time dateTime={run.createdAt}>{new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(run.createdAt))}</time></div>
                {run.errorCode && <p className={css.runError}>{t(failureName(run.errorCode) || "Check the hosting dashboard and logs before deploying again.")}</p>}
                <div className={css.runActions}>{run.url && <a href={run.url} target="_blank" rel="noreferrer">{t("Open application")}<ArrowUpRight aria-hidden size={14} /></a>}<button type="button" className="button" onClick={() => setLogRun(value => value === run.id ? "" : run.id)} aria-expanded={logRun === run.id}><Terminal aria-hidden size={14} />{t("Build logs")}</button></div>
                {logRun === run.id && <BuildLogs runId={run.id} />}
              </li>)}</ol>
            </article>)}
            {!data.targets.some(target => target.projectId === projectId) && <Status>{t("No deployment services yet. Add your first service to get started.")}</Status>}
          </section>
        </div>
      </> : <Status><Link href="/submit">{t("Add a project before setting up deployments.")}</Link></Status>}
    </>}
  </Page>;
}

function DeploymentForm({ projectId, projectName, connections, onAdded }: { projectId: string; projectName: string; connections: Overview["connections"]; onAdded: () => void }) {
  const t = useTranslator();
  const [provider, setProvider] = useState<Host>(connections.find(item => item.provider === "railway")?.connection ? "railway" : "cloudflare");
  const [installation, setInstallation] = useState("");
  const [installationPage, setInstallationPage] = useState(1);
  const [repoPage, setRepoPage] = useState(1);
  const [repository, setRepository] = useState("");
  const [branchPage, setBranchPage] = useState(1);
  const [branch, setBranch] = useState("");
  const [destination, setDestination] = useState("");
  const [accountPage, setAccountPage] = useState(1);
  const [environment, setEnvironment] = useState("");
  const [buildToken, setBuildToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const connected = Boolean(connections.find(item => item.provider === provider)?.connection);
  const installations = useResource<{ items: Array<{ id: number; name: string }>; hasMore: boolean }>(`/deployments/github/installations?page=${installationPage}`, attempt);
  const repos = useResource<{ items: Repo[]; hasMore: boolean }>(installation ? `/deployments/github/repositories?installationId=${installation}&page=${repoPage}` : null, attempt);
  const branches = useResource<{ items: string[]; hasMore: boolean }>(repository ? `/deployments/github/branches?repository=${encodeURIComponent(repository)}&page=${branchPage}` : null, attempt);
  const destinations = useResource<{ projects?: RailwayProject[]; accounts?: Named[]; hasMore?: boolean }>(connected ? `/deployments/destinations/${provider}?page=${accountPage}` : null, attempt);
  const tokens = useResource<{ tokens: Named[] }>(connected && provider === "cloudflare" && destination ? `/deployments/destinations/cloudflare?accountId=${destination}` : null, attempt);
  const selectedProject = destinations.data?.projects?.find(project => project.id === destination);
  const dataError = installations.error || repos.error || branches.error || destinations.error || tokens.error;
  useEffect(() => { if (installations.data?.items.length === 1) setInstallation(String(installations.data.items[0].id)); }, [installations.data]);
  function chooseRepository(value: string) {
    setRepository(value); setBranchPage(1);
    setBranch(repos.data?.items.find(repo => repo.fullName === value)?.defaultBranch ?? "");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true); setError("");
    try {
      const variables: Record<string, string> = {};
      for (const line of String(fields.get("variables") ?? "").split(/\r?\n/)) {
        if (!line.trim()) continue;
        const index = line.indexOf("=");
        if (index < 1 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(line.slice(0, index).trim())) throw new Error("Use one NAME=value per line for environment variables.");
        variables[line.slice(0, index).trim()] = line.slice(index + 1);
      }
      await api("/deployments/targets", { method: "POST", body: JSON.stringify({ projectId, provider, name: String(fields.get("name")), repository, installationId: Number(installation), branch,
        config: { rootDirectory: String(fields.get("rootDirectory") || "/"), buildCommand: String(fields.get("buildCommand") || ""), startCommand: String(fields.get("startCommand") || ""), variables,
          ...(provider === "railway" ? destination && destination !== "new" ? { railwayProjectId: destination, railwayEnvironmentId: environment } : {} : { cloudflareAccountId: destination, cloudflareWorkerName: String(fields.get("workerName")), cloudflareBuildTokenId: buildToken }),
        },
      }) });
      const secretField = form.elements.namedItem("variables");
      if (secretField instanceof HTMLTextAreaElement) secretField.value = "";
      onAdded();
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setSaving(false); }
  }
  return <form className={css.form} onSubmit={submit}>
    {error && <Status error>{t(error)}</Status>}
    {Boolean(dataError) && <LoadError onRetry={() => setAttempt(v => v + 1)}>{t(errorMessage(dataError))}</LoadError>}
    <DeploymentSelect variant="field" label={t("Hosting service")} value={provider} onChange={value => { setProvider(value as Host); setDestination(""); setEnvironment(""); setBuildToken(""); setAccountPage(1); }} options={[["railway", "Railway"], ["cloudflare", "Cloudflare"]]} />
    {!connected ? <Status>{t("Connect this hosting account above to continue.")}</Status> : <>
      <label>{t("Service name")}<input name="name" defaultValue={projectName} required maxLength={80} /></label>
      <DeploymentSelect variant="field" name="installation" required label={t("GitHub account or organization")} value={installation} onChange={value => { setInstallation(value); setRepoPage(1); chooseRepository(""); }} options={[["", t("Choose an account")], ...(installations.data?.items ?? []).map(item => [String(item.id), item.name] as const)]} />
      <Pagination page={installationPage} hasMore={installations.data?.hasMore} onChange={value => { setInstallationPage(value); setInstallation(""); setRepoPage(1); chooseRepository(""); }} />
      {installations.data && !installations.data.items.length && <p className={css.note}>{t("Install the V-House GitHub App on your repositories using the link above, then refresh.")}</p>}
      <DeploymentSelect variant="field" name="repository" required disabled={!installation || !repos.data} label={t("GitHub repository")} value={repository} onChange={chooseRepository} options={[["", t("Choose a repository")], ...(repos.data?.items ?? []).map(repo => [repo.fullName, repo.fullName] as const)]} />
      <Pagination page={repoPage} hasMore={repos.data?.hasMore} onChange={value => { setRepoPage(value); chooseRepository(""); }} />
      <DeploymentSelect variant="field" name="branch" required disabled={!repository || !branches.data} label={t("Branch")} value={branch} onChange={setBranch} options={[["", t("Choose a branch")], ...[...new Set([branch, ...(branches.data?.items ?? [])].filter(Boolean))].map(value => [value, value] as const)]} />
      <Pagination page={branchPage} hasMore={branches.data?.hasMore} onChange={setBranchPage} />
      {provider === "railway" ? <>
        <DeploymentSelect variant="field" required name="destination" label={t("Railway project")} value={destination} onChange={value => { setDestination(value); setEnvironment(""); }} options={[["", t("Choose a project")], ["new", t("Create a new Railway project")], ...(destinations.data?.projects ?? []).map(project => [project.id, project.name] as const)]} />
        {selectedProject && <DeploymentSelect variant="field" required name="environment" label={t("Environment")} value={environment} onChange={setEnvironment} options={[["", t("Choose an environment")], ...selectedProject.environments.map(item => [item.id, item.name] as const)]} />}
        <p className={css.note}>{t("Authorize the Railway GitHub App for this repository too. Free services can sleep and stop when monthly credits run out.")}</p>
      </> : <>
        <DeploymentSelect variant="field" required name="destination" label={t("Cloudflare account")} value={destination} onChange={value => { setDestination(value); setBuildToken(""); }} options={[["", t("Choose an account")], ...(destinations.data?.accounts ?? []).map(item => [item.id, item.name] as const)]} />
        <Pagination page={accountPage} hasMore={destinations.data?.hasMore} onChange={value => { setAccountPage(value); setDestination(""); setBuildToken(""); }} />
        <label>{t("New Worker name")}<input name="workerName" aria-label={t("New Worker name")} aria-describedby="deployment-worker-help" dir="ltr" required pattern="[a-z0-9][a-z0-9-]{0,61}" maxLength={62} placeholder="my-project" /><small id="deployment-worker-help">{t("Choose an unused name. Your repository must be configured for Cloudflare Workers.")}</small></label>
        <DeploymentSelect variant="field" required name="buildToken" disabled={!destination || !tokens.data} label={t("Cloudflare build token")} value={buildToken} onChange={setBuildToken} options={[["", t("Choose a build token")], ...(tokens.data?.tokens ?? []).map(item => [item.id, item.name] as const)]} />
        <p className={css.note}>{t("First authorize the Cloudflare GitHub App and create a build token in Cloudflare. Then refresh this form. Workers supports compatible projects; Docker containers require a paid plan.")} <a href="https://developers.cloudflare.com/workers/ci-cd/builds/" target="_blank" rel="noreferrer">{t("Setup guide")}</a></p>
      </>}
      <details className={css.advanced}><summary>{t("Build settings and environment variables")}</summary>
        <label>{t("Root directory")}<input name="rootDirectory" defaultValue="/" dir="ltr" maxLength={200} /></label>
        <label>{t("Build command")}<input name="buildCommand" dir="ltr" placeholder={provider === "cloudflare" ? "npm run build" : t("Detect automatically")} maxLength={1000} /></label>
        {provider === "railway" && <label>{t("Start command")}<input name="startCommand" dir="ltr" placeholder={t("Detect automatically")} maxLength={1000} /></label>}
        <label>{t("Environment variables")}<textarea name="variables" aria-label={t("Environment variables")} aria-describedby="deployment-variables-help" dir="ltr" rows={5} autoComplete="off" spellCheck={false} placeholder="NAME=value" /><small id="deployment-variables-help">{t(provider === "cloudflare" ? "These are secret build variables. Configure runtime bindings and secrets in Cloudflare." : "Values are encrypted and never returned to this form. Use one NAME=value per line.")}</small></label>
      </details>
      <button className="button primary" type="submit" disabled={saving || !projectId || !repository || !branch || !destination || (provider === "railway" && destination !== "new" && !environment) || (provider === "cloudflare" && !buildToken)}>{t(saving ? "Saving…" : "Add service")}</button>
      <p className={css.note}>{t("Add separate services for a frontend and API when your project needs both. Manage databases in your hosting account and supply their connection settings.")}</p>
    </>}
  </form>;
}

function Pagination({ page, hasMore, onChange }: { page: number; hasMore?: boolean; onChange: (page: number) => void }) {
  const t = useTranslator();
  if (page === 1 && !hasMore) return null;
  return <div className={css.pagination}><button type="button" className="button" disabled={page === 1} onClick={() => onChange(page - 1)}>{t("Previous")}</button><span>{page}</span><button type="button" className="button" disabled={!hasMore || page >= 100} onClick={() => onChange(page + 1)}>{t("Next")}</button></div>;
}
function BuildLogs({ runId }: { runId: string }) {
  const t = useTranslator();
  const [attempt, setAttempt] = useState(0);
  const { data, error } = useResource<{ lines: string[] }>(`/deployments/runs/${runId}/logs`, attempt);
  return <div className={css.logs}>{error ? <LoadError onRetry={() => setAttempt(v => v + 1)}>{t(errorMessage(error))}</LoadError> : !data ? <LoadingIndicator label={t("Loading logs…")} /> : <>
    <button className="button" type="button" onClick={() => setAttempt(v => v + 1)}>{t("Refresh logs")}</button>
    <pre dir="ltr" tabIndex={0} aria-label={t("Build logs")}>{data.lines.join("\n") || t("No logs available yet.")}</pre>
  </>}</div>;
}

function DeploymentSelect(props: ComponentProps<typeof FilterSelect>) {
  return <label><span>{props.label}</span><FilterSelect {...props} variant="field" /></label>;
}
