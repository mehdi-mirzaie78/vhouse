export type ProductEvent = "sign_up" | "login" | "project_view" | "project_vote" | "project_save"
  | "project_share" | "project_website_click" | "project_submit_start" | "project_submit_complete"
  | "project_publish" | "explore_swipe" | "explore_open" | "explore_three" | "comment_created"
  | "builder_follow" | "pwa_install" | "project_preview" | "feedback_request";

// Queue the same gtag commands in development so tests can inspect them without loading Google.
export function track(event: ProductEvent, params: {
  project_id?: string; method?: string; position?: number; surface?: string;
} = {}) {
  if (typeof window === "undefined") return;
  const target = window as Window & { dataLayer?: unknown[] };
  function enqueue(..._args: unknown[]) {
    (target.dataLayer ??= []).push(arguments);
  }
  try { enqueue("event", event, params); }
  catch { /* Analytics must never interrupt a successful action. */ }
}
