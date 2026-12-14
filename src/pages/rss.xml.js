import { SITE, getAuthor, sortedPosts } from "../lib/blog-data.js";

const BASE_URL = SITE.url || "";

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export async function GET() {
  const posts = await sortedPosts();
  const latest = posts.reduce((max, post) => {
    const candidate = post.updated || post.date || "";
    return candidate > max ? candidate : max;
  }, "");
  const lastBuildDate = latest ? new Date(latest).toUTCString() : new Date().toUTCString();
  const selfUrl = `${BASE_URL}/rss.xml`;

  const items = posts.map((post) => {
    const link = `${BASE_URL}/blog/${post.slug}`;
    const author = getAuthor(post.author);
    return [
      "    <item>",
      `      <title>${esc(post.title)}</title>`,
      `      <link>${esc(link)}</link>`,
      `      <guid isPermaLink="true">${esc(link)}</guid>`,
      `      <pubDate>${new Date(post.date).toUTCString()}</pubDate>`,
      author ? `      <dc:creator>${esc(author.name)}</dc:creator>` : "",
      `      <description>${esc(post.excerpt)}</description>`,
      "    </item>",
    ]
      .filter(Boolean)
      .join("\n");
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${esc(SITE.name)}</title>`,
    `    <link>${esc(`${BASE_URL}/`)}</link>`,
    `    <atom:link href="${esc(selfUrl)}" rel="self" type="application/rss+xml" />`,
    `    <description>${esc(SITE.description)}</description>`,
    "    <language>en-us</language>",
    `    <lastBuildDate>${lastBuildDate}</lastBuildDate>`,
    ...items,
    "  </channel>",
    "</rss>",
  ].join("\n");

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
