import fs from "node:fs";
import path from "node:path";

interface RagSourceEntry {
  id?: string;
  title?: string;
  topic?: string;
  category?: string;
  url?: string;
  summary?: string;
  description?: string;
  keywords?: string[];
}

let cachedSources: RagSourceEntry[] | null = null;

function loadRagSources(): RagSourceEntry[] {
  if (cachedSources) return cachedSources;
  try {
    const filePath = path.resolve(process.cwd(), "rag", "sources.json");
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (Array.isArray(raw)) {
        cachedSources = raw;
      } else if (Array.isArray(raw?.sources)) {
        cachedSources = raw.sources;
      } else {
        cachedSources = [];
      }
      return cachedSources!;
    }
  } catch (err) {
    console.warn("[Myra RAG Load Notice]:", err);
  }
  cachedSources = [];
  return cachedSources;
}

export function getRagSourcesCount(): number {
  return loadRagSources().length;
}

/**
 * Retrieves top-matching EdWorld RAG knowledge snippets for a student or admin query.
 */
export function getMyraRagContext(query: string, maxItems = 4): string {
  const sources = loadRagSources();
  if (!sources.length || !query.trim()) return "";

  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  if (!terms.length) return "";

  const scored = sources
    .map((src) => {
      const haystack = [
        src.title,
        src.topic,
        src.category,
        src.summary,
        src.description,
        ...(Array.isArray(src.keywords) ? src.keywords : []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      let score = 0;
      for (const term of terms) {
        if (haystack.includes(term)) score += 1;
      }
      return { src, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems);

  if (!scored.length) return "";

  const lines = scored.map(({ src }) => {
    const label = src.title || src.topic || src.category || "EdWorld Knowledge";
    const detail = src.summary || src.description || src.url || "";
    return `- ${label}: ${detail}`;
  });

  return ["Retrieved EdWorld RAG Knowledge:", ...lines].join("\n");
}

export class MyraRagRetriever {
  static formatRagPromptBlock(query: string, maxItems = 4): string {
    return getMyraRagContext(query, maxItems);
  }
}
