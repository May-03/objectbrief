import { getCollection } from "astro:content";
export { SITE, authors, categories, tags } from "../config/theme.config.ts";
import { authors, categories, tags, STARTER_GUIDES } from "../config/theme.config.ts";

const isoDate = (date) => date?.toISOString().slice(0, 10);
const wordsPerMinute = 220;

export const stripMdxProse = (text = "") =>
  String(text)
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, " ")
    .replace(/^export\s+[\s\S]*?;?\s*$/gm, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*`[\](){}|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const estimateReadingTime = (text = "") => {
  const words = stripMdxProse(text).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / wordsPerMinute));
};

export const imageSrc = (image) => (typeof image === "string" ? image : image?.src);

const searchTextFrom = (entry) => {
  const body = stripMdxProse(entry?.body || "");
  return [entry?.data?.title, entry?.data?.excerpt, body.slice(0, 16000)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
};

export const normalizePost = (entry) => ({
  slug: entry.id,
  ...entry.data,
  date: isoDate(entry.data.date),
  updated: isoDate(entry.data.updated),
  readingTime: entry.data.readingTime ?? estimateReadingTime(entry.body),
  searchText: searchTextFrom(entry),
});

let postsPromise;
export const posts = () => {
  if (!postsPromise) {
    postsPromise = getCollection("blog", ({ data }) => !data.draft).then((entries) =>
      entries.map(normalizePost),
    );
  }
  return postsPromise;
};

export const getPost = async (slug) => (await posts()).find((post) => post.slug === slug);
export const getAuthor = (slug) => authors.find((author) => author.slug === slug);
export const getCategory = (slug) => categories.find((category) => category.slug === slug);
const titleCase = (slug) =>
  slug
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");

/* A tag defined in the config keeps its curated name; any other tag used in
   frontmatter still resolves, so post pages never link to a missing tag page. */
export const getTag = (slug) => tags.find((tag) => tag.slug === slug) ?? { slug, name: titleCase(slug) };

/* Every tag in use, with its post count. */
let usedTagsPromise;
export const usedTags = () => {
  if (!usedTagsPromise) {
    usedTagsPromise = posts().then((all) => {
      const counts = new Map();
      for (const post of all) {
        for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([slug, count]) => ({ ...getTag(slug), count }))
        .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
    });
  }
  return usedTagsPromise;
};

/* Archive pages with fewer posts than this are thin: kept for visitors,
   excluded from the sitemap and marked noindex,follow. */
export const MIN_INDEXABLE_POSTS = 3;

export const starterGuides = async () => {
  const bySlug = new Map((await sortedPosts()).map((post) => [post.slug, post]));
  return STARTER_GUIDES.map((slug) => bySlug.get(slug)).filter(Boolean);
};

/* Meta descriptions render best at about 155 characters. Longer ones are cut
   at a sentence end when one fits, otherwise at a word boundary. */
export const fitDescription = (text = "", max = 158) => {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max);
  const sentence = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("? "), slice.lastIndexOf("! "));
  if (sentence > 90) return slice.slice(0, sentence + 1);
  return slice.replace(/\s+\S*$/, "").replace(/[,;:\-–—]$/, "") + "…";
};
export const postsByCategory = async (slug) =>
  (await sortedPosts()).filter((post) => post.category === slug);
export const postsByTag = async (slug) =>
  (await sortedPosts()).filter((post) => post.tags.includes(slug));
export const postsByAuthor = async (slug) =>
  (await sortedPosts()).filter((post) => post.author === slug);
let sortedPostsPromise;
export const sortedPosts = () => {
  if (!sortedPostsPromise) {
    // Newest first; same-day posts fall back to slug order so the archive does not
    // reshuffle itself between builds.
    sortedPostsPromise = posts().then((all) =>
      [...all].sort(
        (a, b) => new Date(b.date) - new Date(a.date) || a.slug.localeCompare(b.slug),
      ),
    );
  }
  return sortedPostsPromise;
};
export const featuredPost = async () => {
  const sorted = await sortedPosts();
  return sorted.find((post) => post.featured) ?? sorted[0];
};
export const popularPosts = async () => (await sortedPosts()).slice(0, 4);
export const latestPosts = async (n = 6) => (await sortedPosts()).slice(0, n);
export const relatedPosts = async (post, n = 6) => {
  const graph = await relatedGraph(n);
  return graph.get(post.slug) ?? [];
};

const COMPANION_PAIRS = [
  ["foam-liner-vs-induction-seal-liner", "pressure-sensitive-vs-induction-seal-liners"],
  ["shrink-bands-for-essential-oil-dropper-bottles", "shrink-bands-for-olive-oil-bottles"],
  ["felt-vs-rubber-chair-pads-for-vinyl-floors", "rug-pads-for-hardwood-and-vinyl-floors-felt-vs-natural-rubber"],
];

const COMPANION_MAP = new Map();
for (const [a, b] of COMPANION_PAIRS) {
  if (!COMPANION_MAP.has(a)) COMPANION_MAP.set(a, new Set());
  if (!COMPANION_MAP.has(b)) COMPANION_MAP.set(b, new Set());
  COMPANION_MAP.get(a).add(b);
  COMPANION_MAP.get(b).add(a);
}

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "after", "batch", "batches", "before", "best",
  "buy", "buying", "by", "can", "check", "checks", "choose", "choosing", "compare",
  "do", "does", "first", "fit", "fits", "fix", "fixes", "for", "from", "guide", "how",
  "if", "in", "into", "is", "it", "its", "keep", "keeps", "make", "match", "more", "my",
  "need", "needs", "not", "of", "off", "on", "one", "or", "out", "per", "real", "right",
  "should", "size", "sizes", "sizing", "small", "still", "stop", "test", "testing",
  "that", "the", "this", "three", "to", "two", "up", "use", "using", "vs", "what",
  "when", "which", "why", "will", "with", "without", "won", "wont", "work", "you", "your",
]);

const normalizeToken = (raw) => {
  let t = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (t.length < 3 || STOP_WORDS.has(t)) return "";
  if (t.endsWith("ies") && t.length > 4) t = t.slice(0, -3) + "y";
  else if (t.endsWith("es") && /(sh|ch|x|z|s)es$/.test(t)) t = t.slice(0, -2);
  else if (t.endsWith("s") && !t.endsWith("ss") && t.length > 3) t = t.slice(0, -1);
  return STOP_WORDS.has(t) ? "" : t;
};

const extractTokens = (post) => {
  const weights = new Map();
  const add = (text, w) => {
    for (const part of String(text || "").split(/[^a-zA-Z0-9]+/)) {
      const tok = normalizeToken(part);
      if (!tok) continue;
      weights.set(tok, Math.max(weights.get(tok) ?? 0, w));
    }
  };
  add(post.slug, 1.25);
  add(post.title, 1.0);
  for (const tag of post.tags || []) add(tag, 0.75);
  return weights;
};

const pairHash = (a, b) => {
  const s = `${a}|${b}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
};

const relatedGraphPromises = new Map();
const relatedGraph = (n = 6) => {
  if (!relatedGraphPromises.has(n)) {
    relatedGraphPromises.set(
      n,
      sortedPosts().then((all) => {
        const bySlug = new Map(all.map((p) => [p.slug, p]));
        const slugs = all.map((p) => p.slug).sort();
        const tokenMaps = new Map(all.map((p) => [p.slug, extractTokens(p)]));

        // Document frequency and IDF weights
        const df = new Map();
        for (const tmap of tokenMaps.values()) {
          for (const tok of tmap.keys()) df.set(tok, (df.get(tok) ?? 0) + 1);
        }
        const totalDocs = all.length || 1;
        const idf = new Map();
        for (const [tok, count] of df.entries()) {
          idf.set(tok, Math.log((totalDocs + 1) / (count + 1)) + 1);
        }

        const scorePair = (a, b) => {
          let s = 0;
          if (a.category === b.category) s += 4.0;
          const sharedTags = a.tags.filter((tag) => b.tags.includes(tag)).length;
          s += Math.min(4.5, sharedTags * 1.5);
          const tA = tokenMaps.get(a.slug);
          const tB = tokenMaps.get(b.slug);
          for (const [tok, wA] of tA.entries()) {
            const wB = tB.get(tok);
            if (wB) s += (idf.get(tok) ?? 1) * Math.min(wA, wB);
          }
          if (COMPANION_MAP.get(a.slug)?.has(b.slug)) s += 25.0;
          return s;
        };

        // Precompute top candidate lists per slug
        const scores = new Map();
        const candidatesBySlug = new Map();
        for (const slugA of slugs) {
          const a = bySlug.get(slugA);
          const row = new Map();
          const list = [];
          for (const slugB of slugs) {
            if (slugA === slugB) continue;
            const b = bySlug.get(slugB);
            const sc = scorePair(a, b);
            row.set(slugB, sc);
            list.push({ slug: slugB, score: sc, sameCat: a.category === b.category });
          }
          list.sort(
            (x, y) =>
              y.score - x.score ||
              (y.sameCat ? 1 : 0) - (x.sameCat ? 1 : 0) ||
              pairHash(slugA, y.slug) - pairHash(slugA, x.slug),
          );
          scores.set(slugA, row);
          candidatesBySlug.set(slugA, list);
        }

        const selected = new Map(slugs.map((s) => [s, []]));
        const inbound = new Map(slugs.map((s) => [s, 0]));
        const coreSlots = Math.min(3, n);

        // Pass 1: top semantic core slots
        for (const slug of slugs) {
          const picks = candidatesBySlug.get(slug).slice(0, coreSlots).map((c) => c.slug);
          selected.set(slug, picks);
          for (const target of picks) inbound.set(target, (inbound.get(target) ?? 0) + 1);
        }

        // Pass 2: fill remaining slots with reciprocity & cluster-coverage balancing
        for (let slot = coreSlots; slot < n; slot++) {
          for (const slug of slugs) {
            const current = selected.get(slug);
            const used = new Set(current);
            const candidates = candidatesBySlug.get(slug);
            let bestSlug = null;
            let bestVal = -Infinity;
            for (const c of candidates) {
              if (used.has(c.slug)) continue;
              if (!c.sameCat && c.score < 3.0) continue;
              const inc = inbound.get(c.slug) ?? 0;
              const scarcityBonus = inc === 0 ? 10.0 : inc === 1 ? 5.5 : inc === 2 ? 2.0 : 0;
              const val =
                (c.score + (c.sameCat ? 3.5 : 0)) / (1 + 0.55 * inc) +
                scarcityBonus +
                0.05 * pairHash(slug, c.slug);
              if (val > bestVal) {
                bestVal = val;
                bestSlug = c.slug;
              }
            }
            if (!bestSlug) {
              const fallback = candidates.find((c) => !used.has(c.slug));
              if (fallback) bestSlug = fallback.slug;
            }
            if (bestSlug) {
              current.push(bestSlug);
              inbound.set(bestSlug, (inbound.get(bestSlug) ?? 0) + 1);
            }
          }
        }

        // Pass 3: guarantee every article receives at least 2 contextual inbound links
        const minInbound = 2;
        for (let pass = 0; pass < 4; pass++) {
          const underLinked = slugs.filter((s) => (inbound.get(s) ?? 0) < minInbound);
          if (underLinked.length === 0) break;
          for (const target of underLinked) {
            while ((inbound.get(target) ?? 0) < minInbound) {
              let bestHost = null;
              let bestReplaceIdx = -1;
              let bestGain = -Infinity;
              const targetPost = bySlug.get(target);
              for (const host of slugs) {
                if (host === target) continue;
                const list = selected.get(host);
                if (list.includes(target)) continue;
                // Find the most over-linked non-companion slot in the secondary half (or last slot)
                let replaceIdx = -1;
                let maxVictimInc = 2;
                for (let idx = list.length - 1; idx >= coreSlots; idx--) {
                  const cand = list[idx];
                  if (COMPANION_MAP.get(host)?.has(cand)) continue;
                  const vInc = inbound.get(cand) ?? 0;
                  if (vInc > maxVictimInc) {
                    maxVictimInc = vInc;
                    replaceIdx = idx;
                  }
                }
                if (replaceIdx === -1) continue;
                const hostPost = bySlug.get(host);
                const sim = scores.get(host).get(target) ?? 0;
                const sameCat = hostPost.category === targetPost.category ? 6.0 : 0;
                const gain = sim + sameCat + 0.2 * maxVictimInc;
                if (gain > bestGain) {
                  bestGain = gain;
                  bestHost = host;
                  bestReplaceIdx = replaceIdx;
                }
              }
              if (!bestHost) break;
              const list = selected.get(bestHost);
              const removed = list[bestReplaceIdx];
              list[bestReplaceIdx] = target;
              inbound.set(removed, (inbound.get(removed) ?? 1) - 1);
              inbound.set(target, (inbound.get(target) ?? 0) + 1);
            }
          }
        }

        // Sort each post's picks by semantic score so top 3 visual cards are always the strongest matches
        const result = new Map();
        for (const slug of slugs) {
          const row = scores.get(slug);
          const ordered = [...selected.get(slug)].sort(
            (a, b) => (row.get(b) ?? 0) - (row.get(a) ?? 0) || a.localeCompare(b),
          );
          result.set(
            slug,
            ordered.map((s) => bySlug.get(s)).filter(Boolean),
          );
        }
        return result;
      }),
    );
  }
  return relatedGraphPromises.get(n);
};

const FAQ_HEADING_RE =
  /^(faq|faqs|frequently asked questions|common questions|questions (?:buyers|readers|people)(?: (?:often|commonly|usually))? ask|buyer questions|troubleshooting questions buyers ask)\b/i;

const cleanFaqText = (raw = "") =>
  String(raw)
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, " ")
    .replace(/^export\s+[\s\S]*?;?\s*$/gm, " ")
    .replace(/```[\s\S]*?```/g, " ")
    // Remove self-closing MDX/HTML tags (e.g. <ProductBox ... />)
    .replace(/<[A-Z][A-Za-z0-9]*\b[\s\S]*?\/>/g, " ")
    // Remove paired custom PascalCase MDX components and their contents
    .replace(/<([A-Z][A-Za-z0-9]*)\b[^>]*>[\s\S]*?<\/\1>/g, " ")
    // Unwrap simple inline HTML tags while keeping text
    .replace(/<\/?[a-z][a-z0-9-]*\b[^>]*>/gi, " ")
    // Replace markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Strip inline citation footnotes like [1] or [1][2]
    .replace(/\s*(?:\[\d+\])+/g, "")
    // Strip markdown emphasis/code markers
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, "$1$2")
    // Normalize list items and headings
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/^#+\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();

export const extractFaqItems = (body = "") => {
  const source = String(body || "");
  if (!source) return [];

  const h2Matches = [...source.matchAll(/^##\s+(.+?)\s*$/gm)];
  if (h2Matches.length === 0) return [];

  let section = "";
  const h2QuestionPairs = [];

  for (let i = 0; i < h2Matches.length; i++) {
    const heading = h2Matches[i][1].trim();
    if (!FAQ_HEADING_RE.test(heading)) continue;

    const start = h2Matches[i].index + h2Matches[i][0].length;
    const end = i + 1 < h2Matches.length ? h2Matches[i + 1].index : source.length;
    section = source.slice(start, end).trim();

    // Handle FAQ sections where the questions themselves are written as consecutive `## ...?` headings
    if (!section) {
      for (let j = i + 1; j < h2Matches.length; j++) {
        const qHeading = h2Matches[j][1].trim();
        if (!qHeading.endsWith("?")) break;
        const aStart = h2Matches[j].index + h2Matches[j][0].length;
        const aEnd = j + 1 < h2Matches.length ? h2Matches[j + 1].index : source.length;
        h2QuestionPairs.push({
          question: cleanFaqText(qHeading),
          answer: cleanFaqText(source.slice(aStart, aEnd)),
        });
      }
    }
    break;
  }

  let pairs = [];

  if (h2QuestionPairs.length >= 2) {
    pairs = h2QuestionPairs;
  } else if (section) {
    // Format A: ### Question headings
    const h3Matches = [...section.matchAll(/^###\s+(.+?)\s*$/gm)];
    if (h3Matches.length >= 2) {
      for (let i = 0; i < h3Matches.length; i++) {
        const q = cleanFaqText(h3Matches[i][1]);
        const aStart = h3Matches[i].index + h3Matches[i][0].length;
        const aEnd = i + 1 < h3Matches.length ? h3Matches[i + 1].index : section.length;
        const a = cleanFaqText(section.slice(aStart, aEnd));
        pairs.push({ question: q, answer: a });
      }
    } else {
      // Format B: Standalone **Question?** paragraphs
      const boldMatches = [...section.matchAll(/^\*\*([^*\n]+?\?)\*\*\s*$/gm)];
      if (boldMatches.length >= 2) {
        for (let i = 0; i < boldMatches.length; i++) {
          const q = cleanFaqText(boldMatches[i][1]);
          const aStart = boldMatches[i].index + boldMatches[i][0].length;
          const aEnd = i + 1 < boldMatches.length ? boldMatches[i + 1].index : section.length;
          const a = cleanFaqText(section.slice(aStart, aEnd));
          pairs.push({ question: q, answer: a });
        }
      } else {
        // Format C: Inline Q&A paragraphs (`Question? Answer...`)
        const paragraphs = section
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean);
        for (const para of paragraphs) {
          const m = para.match(/^(?:\*\*)?([^?\n]{10,180}\?)(?:\*\*)?\s+([\s\S]+)$/);
          if (m) {
            pairs.push({
              question: cleanFaqText(m[1]),
              answer: cleanFaqText(m[2]),
            });
          }
        }
      }
    }
  }

  const seen = new Set();
  const valid = [];
  for (const item of pairs) {
    if (!item.question || !item.answer) continue;
    if (item.question.length < 10 || item.answer.length < 20) continue;
    const key = item.question.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(item);
  }

  return valid.length >= 2 ? valid : [];
};

export const adjacentPosts = async (post) => {
  const sorted = await sortedPosts();
  const index = sorted.findIndex((candidate) => candidate.slug === post.slug);
  return { prev: sorted[index + 1], next: sorted[index - 1] };
};

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
