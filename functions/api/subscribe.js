// Cloudflare Pages Function mirroring src/pages/api/subscribe.ts (used on Vercel).
// Env vars (set in the Pages project): BENCHMARK_API_KEY, BENCHMARK_API_BASE_URL,
// BENCHMARK_LIST_ID, optional BENCHMARK_CONTACT_STRUCTURE_ID, optional SITE_URL.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_CONTACT_STRUCTURE_ID = "6aabad92bcc5301fb756f6f5";
const DEFAULT_SITE_URL = "https://objectbrief.com";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function isAllowedOrigin(request, env) {
  const candidate = request.headers.get("origin") || request.headers.get("referer");
  if (!candidate) return true;

  try {
    const parsed = new URL(candidate);
    const siteOrigin = new URL(env?.SITE_URL || env?.PUBLIC_SITE_URL || DEFAULT_SITE_URL).origin;
    const requestOrigin = new URL(request.url).origin;
    if (parsed.origin === siteOrigin || parsed.origin === requestOrigin) return true;
    if (
      (requestOrigin.includes("localhost") || requestOrigin.includes("127.0.0.1")) &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  if (!isAllowedOrigin(request, env)) {
    return json({ message: "Forbidden." }, 403);
  }

  let body;
  try {
    const type = request.headers.get("content-type") || "";
    body = type.includes("application/json")
      ? await request.json()
      : Object.fromEntries(await request.formData());
  } catch {
    return json({ message: "Please enter a valid email address." }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ message: "Please enter a valid email address." }, 400);
  }

  if (typeof body.company === "string" && body.company.trim()) return json({ ok: true });

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !emailPattern.test(email)) {
    return json({ message: "Please enter a valid email address." }, 400);
  }

  const apiKey = env?.BENCHMARK_API_KEY;
  const apiBaseUrl = env?.BENCHMARK_API_BASE_URL?.replace(/\/$/, "");
  const listId = env?.BENCHMARK_LIST_ID;
  const contactStructureId =
    env?.BENCHMARK_CONTACT_STRUCTURE_ID || DEFAULT_CONTACT_STRUCTURE_ID;
  if (!apiKey || !apiBaseUrl || !listId) {
    return json(
      { message: "Newsletter signup is being configured. Please try again soon." },
      503,
    );
  }

  try {
    const res = await fetch(`${apiBaseUrl}/api/contact`, {
      method: "POST",
      headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        key: email,
        contactStructureId,
        lists: [{ _id: listId, action: "add" }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return json({ ok: true, message: "Thanks — you’re on the list." });
    if ([400, 409, 422].includes(res.status)) {
      return json(
        { message: "This email could not be added. It may already be on the list." },
        400,
      );
    }
    return json({ message: "Unable to subscribe right now. Please try again later." }, 502);
  } catch {
    return json({ message: "Unable to subscribe right now. Please try again later." }, 502);
  }
}
