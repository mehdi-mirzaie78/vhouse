import type { Project } from './types';

export function suggestDeployment({ website, kind, stage, tags, repositoryUrl, links, images }: Pick<Project, 'website' | 'kind' | 'stage' | 'tags' | 'repositoryUrl' | 'links'> & { images?: { kind?: string | null }[] }) {
  if (website.trim() || kind === 'mobile' || links?.some(link => /^(demo|live|website|سایت|دمو)$/i.test(link.label?.trim()))) return false;
  const web = kind === 'web' || images?.some(image => image.kind === 'web') ||
    tags.some(tag => /^(next(\.js|js)?|react(\.js)?|vue(\.js)?|svelte|vite|html5?|nuxt|astro|angular|webgl|javascript|django|flask|express|node(\.js)?)$/i.test(tag));
  if (web) return true;
  if (kind === 'game' || images?.some(image => image.kind === 'mobile') ||
    tags.some(tag => /^(swift|kotlin|flutter|react native|android|ios|unity|unreal engine)$/i.test(tag))) return false;
  return stage === 'building' || Boolean(repositoryUrl?.trim());
}
