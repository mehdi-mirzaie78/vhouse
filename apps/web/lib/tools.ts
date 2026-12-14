import type { Maker } from "./types";

export const toolCategories = {
  ide: "IDE",
  ide_plugin: "IDE plugin",
  cli: "Command line",
  app_builder: "App builder",
  agent: "Agent",
  code_review: "Code review",
  other: "Other",
} as const;

export const toolTags = {
  multiple_models: "Multiple models",
  free: "Free",
  desktop: "Desktop",
  web: "Web",
  open_source: "Open source",
  self_hosted: "Self-hosted",
  tab_completion: "Tab completion",
} as const;

export const toolPricing = {
  free: "Free",
  freemium: "Freemium",
  paid: "Paid",
  open_source: "Open source",
} as const;

export const iranAnswers = {
  yes: "Yes",
  no: "No",
  unknown: "Unknown",
} as const;

export const iranFields = [
  ["worksFromIran", "Works without VPN"],
  ["iranPayment", "Accepts Iranian cards or crypto"],
  ["persianSupport", "Persian support"],
] as const;

export const toolSorts = {
  top: "Most votes",
  used: "Most used",
  new: "Newest",
} as const;

export type ToolCategory = keyof typeof toolCategories;
export type ToolTag = keyof typeof toolTags;
export type ToolPricing = keyof typeof toolPricing;
export type IranAnswer = keyof typeof iranAnswers;
export type ToolSort = keyof typeof toolSorts;

export interface ToolVoteResult {
  votes: number;
  voted: boolean;
}

export interface ToolSummary extends ToolVoteResult {
  slug: string;
  name: string;
  tagline: string;
  category: ToolCategory;
  tags: ToolTag[];
  pricing: ToolPricing;
  worksFromIran: IranAnswer;
  iranPayment: IranAnswer;
  persianSupport: IranAnswer;
  catalogId: string | null;
  createdAt: string;
  usedBy: number;
}

export interface ToolProjectUse {
  slug: string;
  name: string;
  tagline: string;
}

export interface Tool extends ToolSummary {
  description: string;
  website: string;
  status: "pending" | "approved" | "rejected";
  projects: ToolProjectUse[];
}

export interface ToolsPage {
  items: ToolSummary[];
}

export type ToolViewer = Maker | null;
