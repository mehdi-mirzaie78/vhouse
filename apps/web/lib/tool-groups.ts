/** Broad groups for browsing about 140 tool categories. Labels are translation keys. */
export const toolGroups: ReadonlyArray<{ id: string; label: string; categories: readonly string[] }> = [
  { id: "chat", label: "Assistants and agents", categories: ["assistant", "agents", "agent", "companion-roleplay", "chatbot-builders", "models", "prompt-tools", "memory", "computer-use", "digital-personas"] },
  { id: "code", label: "Code and development", categories: ["codeassist", "devtools", "ai-ide", "ide", "ide_plugin", "cli", "appbuilder", "app_builder", "no-code", "website-builders", "code-review", "code_review", "qa-automation", "debugging", "api", "mcp", "database-tools", "sql", "observability", "cloud-management", "fine-tuning", "integrations", "run-locally", "autocomplete"] },
  { id: "writing", label: "Writing and language", categories: ["writing", "text-generation", "rewrite", "translation", "localization", "language-learning", "storytelling", "email", "newsletter", "docs", "document-ai", "pdf", "citations"] },
  { id: "image", label: "Image and design", categories: ["imagegen", "imageedit", "visual-creation", "background-removal", "upscaling", "inpainting", "outpainting", "image-to-prompt", "image-understanding", "logo-generator", "character-design", "meme-generator", "infographics", "svg", "thumbnails", "3d-generation", "3d-printing", "ar-vr", "styling", "home-design", "arhitecture-interior-design", "architecture", "fashion", "realism", "synthid"] },
  { id: "video", label: "Video", categories: ["videogen", "videoedit", "video", "video-avatars", "video-enhancer", "video-subtitling", "video-understanding", "animation", "clipping", "lip-sync", "dubbing", "song-dubbing"] },
  { id: "audio", label: "Audio and music", categories: ["tts", "voiceclone", "transcription", "stt", "speechapi", "music-generation", "audio", "sound-creation", "podcast", "denoise", "realtime"] },
  { id: "work", label: "Productivity", categories: ["productivity", "automation", "workflow-automation", "meeting-intelligence", "note-taking-apps", "knowledge-management", "project-management", "calendar-scheduling", "slides", "spreadsheets", "diagramming", "mind-mapping", "team-collaboration", "mobile-companion", "instant-file-search"] },
  { id: "research", label: "Research and data", categories: ["ai-search", "research-tools", "deep-research", "academia", "data-analysis", "data-labeling", "synthetic-data", "sentiment-analysis", "computer-vision", "geospatial", "local-search-engines", "crawling-scrapping", "web-browsing", "ai-news-tracker", "ai-newsletters", "ai-directories", "reading", "weather"] },
  { id: "marketing", label: "Marketing and sales", categories: ["marketing", "ads", "seo", "social-media", "outreach", "crm", "market-research", "brand-strategy", "e-commerce", "support", "events", "content-moderation"] },
  { id: "business", label: "Business and law", categories: ["business-tools", "finanace-accounting", "fintech", "stocks-investing", "tax-accounting", "insurance", "legal", "contract-management", "patent-tools", "compliance", "soc-2-compliance", "hr-recruitment", "cv-data", "job-tools", "real-estate", "identity", "privacy", "cybersecurity", "government", "nonprofit", "hotel-lobby"] },
  { id: "learning", label: "Learning and life", categories: ["education", "teaching-humans", "medical", "medical-imaging", "telemedicine", "mental-health", "fitness-wellness", "wellness", "nutrition", "food", "travel", "gaming", "sports-analytics", "dating", "parenting", "pets", "accessibility"] },
  { id: "industry", label: "Industry and science", categories: ["manufacturing", "construction", "robotics", "iot", "supply-chain", "fleet-management", "energy", "climate", "cleantech", "farming", "biotech", "drug-discovery", "space-tech", "web3"] },
];

export const otherToolGroup = { id: "other", label: "Other", categories: ["other", "others"] } as const;

const groupByCategory = new Map(toolGroups.flatMap((group) => group.categories.map((category) => [category, group.id] as const)));

export function toolGroupId(category: string) {
  return groupByCategory.get(category) ?? otherToolGroup.id;
}
