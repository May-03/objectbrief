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
export const relatedPosts = async (post, n = 3) =>
  (await sortedPosts())
    .filter((candidate) => candidate.slug !== post.slug)
    .sort((a, b) => {
      const score = (candidate) =>
        (candidate.category === post.category ? 2 : 0) +
        candidate.tags.filter((tag) => post.tags.includes(tag)).length;
      return score(b) - score(a);
    })
    .slice(0, n);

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
