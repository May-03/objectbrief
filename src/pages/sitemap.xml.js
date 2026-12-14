import {
  SITE,
  authors,
  categories,
  sortedPosts,
  usedTags,
  MIN_INDEXABLE_POSTS,
} from "../lib/blog-data.js";

const BASE_URL = SITE.url || "";

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const latestDateOf = (list) => {
  let latest = "";
  for (const post of list) {
    const candidate = post.updated || post.date || "";
    if (candidate > latest) latest = candidate;
  }
  return latest || undefined;
};

export async function GET() {
  const posts = await sortedPosts();
  const newest = latestDateOf(posts);

  const indexableCategories = categories
    .map((category) => {
      const catPosts = posts.filter((post) => post.category === category.slug);
      return { category, count: catPosts.length, lastmod: latestDateOf(catPosts) };
    })
    .filter((item) => item.count >= MIN_INDEXABLE_POSTS);

  const indexableTags = (await usedTags())
    .filter((tag) => tag.count >= MIN_INDEXABLE_POSTS)
    .map((tag) => {
      const tagPosts = posts.filter((post) => post.tags.includes(tag.slug));
      return { tag, lastmod: latestDateOf(tagPosts) };
    });

  const authorEntries = authors.map((author) => {
    const authorPosts = posts.filter((post) => post.author === author.slug);
    return { path: `/authors/${author.slug}`, lastmod: latestDateOf(authorPosts) };
  });

  const entries = [
    { path: "/", lastmod: newest },
    { path: "/blog", lastmod: newest },
    { path: "/about" },
    { path: "/contact" },
    { path: "/affiliate-disclosure" },
    { path: "/privacy" },
    ...posts.map((post) => ({
      path: `/blog/${post.slug}`,
      lastmod: post.updated || post.date,
    })),
    ...indexableCategories.map(({ category, lastmod }) => ({
      path: `/categories/${category.slug}`,
      lastmod,
    })),
    ...indexableTags.map(({ tag, lastmod }) => ({
      path: `/tags/${tag.slug}`,
      lastmod,
    })),
    ...authorEntries,
  ];

  const urls = entries.map((entry) =>
    [
      "  <url>",
      `    <loc>${esc(`${BASE_URL}${entry.path}`)}</loc>`,
      entry.lastmod ? `    <lastmod>${esc(entry.lastmod)}</lastmod>` : null,
      "  </url>",
    ]
      .filter(Boolean)
      .join("\n"),
  );

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
  ].join("\n");

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
