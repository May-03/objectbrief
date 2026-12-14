import { sortedPosts } from "../lib/blog-data.js";

export async function GET() {
  const posts = await sortedPosts();
  const index = Object.fromEntries(posts.map((post) => [post.slug, post.searchText]));
  return new Response(JSON.stringify(index), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
