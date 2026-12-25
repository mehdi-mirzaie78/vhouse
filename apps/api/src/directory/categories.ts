/** Categories from the open best-of-ai catalog that have no equivalent in the existing directory taxonomy. */
export const catalogCategoryNames: Record<string, string> = {
  "3d-printing": "3D Printing", academia: "Academia", accessibility: "Accessibility", "ai-directories": "AI Directories",
  "ai-newsletters": "AI Newsletters", animation: "Animation", "ar-vr": "AR/VR", architecture: "Architecture", audio: "Audio",
  biotech: "Biotech", "business-tools": "Business Tools", "calendar-scheduling": "Calendar Scheduling",
  "character-design": "Character Design", "chatbot-builders": "Chatbot Builders", cleantech: "CleanTech", climate: "Climate",
  "cloud-management": "Cloud Management", compliance: "Compliance", "computer-vision": "Computer Vision",
  construction: "Construction", "content-moderation": "Content Moderation", "contract-management": "Contract Management",
  crm: "CRM", "data-labeling": "Data Labeling", "database-tools": "Database Tools", dating: "Dating", debugging: "Debugging",
  devtools: "DevTools", diagramming: "Diagramming", "document-ai": "Document AI", "drug-discovery": "Drug Discovery",
  energy: "Energy", events: "Events", farming: "Farming", fashion: "Fashion", fintech: "FinTech",
  "fleet-management": "Fleet Management", food: "Food", gaming: "Gaming", geospatial: "Geospatial", government: "Government",
  "home-design": "Home Design", identity: "Identity", infographics: "Infographics", insurance: "Insurance", iot: "IoT",
  "job-tools": "Job Tools", "knowledge-management": "Knowledge Management", "language-learning": "Language Learning",
  "local-search-engines": "Local Search Engines", localization: "Localization", "logo-generator": "Logo Generator",
  manufacturing: "Manufacturing", "market-research": "Market Research", marketing: "Marketing", "medical-imaging": "Medical Imaging",
  "meme-generator": "Meme Generator", "mental-health": "Mental Health", "mind-mapping": "Mind Mapping", models: "Models",
  "no-code": "No-Code", nonprofit: "Nonprofit", "note-taking-apps": "Note-Taking Apps", nutrition: "Nutrition",
  observability: "Observability", others: "Others", parenting: "Parenting", "patent-tools": "Patent Tools", pets: "Pets",
  privacy: "Privacy", productivity: "Productivity", "project-management": "Project Management", "prompt-tools": "Prompt Tools",
  reading: "Reading", "real-estate": "Real Estate", "research-tools": "Research Tools", robotics: "Robotics",
  "sentiment-analysis": "Sentiment Analysis", "space-tech": "Space Tech", "sports-analytics": "Sports Analytics",
  storytelling: "Storytelling", "supply-chain": "Supply Chain", "synthetic-data": "Synthetic Data",
  "tax-accounting": "Tax & Accounting", telemedicine: "Telemedicine", travel: "Travel", video: "Video",
  "video-enhancer": "Video Enhancer", "video-subtitling": "Video Subtitling", weather: "Weather", web3: "Web3",
  "website-builders": "Website Builders", wellness: "Wellness", "workflow-automation": "Workflow Automation",
};

/** Upstream category slug to the directory slug that already means the same thing. */
export const categoryAliases: Record<string, string> = {
  "3d": "3d-generation", "ad-generator": "ads", "ai-agents": "agents", "ai-companion": "companion-roleplay",
  "api-tools": "api", "app-builders": "appbuilder", "background-remover": "background-removal", chatbots: "assistant",
  "code-assistant": "codeassist", copywriting: "writing", "customer-support": "support", data: "data-analysis",
  documentation: "docs", "email-assistants": "email", finance: "finanace-accounting", fitness: "fitness-wellness",
  "graphic-design": "visual-creation", healthcare: "medical", hr: "hr-recruitment", "image-editing": "imageedit",
  "image-generation": "imagegen", "lead-generation": "outreach", "learning-tools": "education", "legal-assistants": "legal",
  "meeting-assistants": "meeting-intelligence", "personal-assistants": "assistant", presentation: "slides",
  recruiting: "hr-recruitment", "resume-tools": "cv-data", "sales-tools": "outreach", "search-engines": "ai-search",
  "social-media-tools": "social-media", "software-testing": "qa-automation", "talking-avatar-generator": "video-avatars",
  "text-to-speech": "tts", translator: "translation", "video-editor": "videoedit", "video-generator": "videogen",
  "voice-cloning": "voiceclone", "writing-assistants": "writing",
};

export function directoryCategory(slug: string) {
  return categoryAliases[slug] ?? (slug || "others");
}
