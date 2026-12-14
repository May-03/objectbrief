import type { APIRoute } from "astro";
import { SITE } from "../../config/theme.config.ts";

export const prerender = false;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_CONTACT_STRUCTURE_ID = "6aabad92bcc5301fb756f6f5";

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function readEnv(name: string): string | undefined {
  const fromImport = (import.meta.env as Record<string, string | undefined>)[name];
  if (fromImport) return fromImport;
  if (typeof process !== "undefined" && process.env?.[name]) return process.env[name];
  return undefined;
}

function isAllowedOrigin(request: Request): boolean {
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const candidate = originHeader || refererHeader;
  if (!candidate) return true;

  try {
    const parsed = new URL(candidate);
    const siteOrigin = new URL(SITE.url).origin;
    const requestOrigin = new URL(request.url).origin;
    if (parsed.origin === siteOrigin || parsed.origin === requestOrigin) return true;
    if (
      import.meta.env.DEV &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const POST: APIRoute = async ({ request }) => {
  if (!isAllowedOrigin(request)) {
    return json({ message: "Forbidden." }, 403);
  }

  let parsedBody: unknown;
  try {
    const contentType = request.headers.get("content-type") || "";
    parsedBody = contentType.includes("application/json")
      ? await request.json()
      : Object.fromEntries(await request.formData());
  } catch {
    return json({ message: "Please enter a valid email address." }, 400);
  }

  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    return json({ message: "Please enter a valid email address." }, 400);
  }
  const body = parsedBody as Record<string, unknown>;

  // Quietly discard obvious bot submissions without revealing the honeypot.
  if (typeof body.company === "string" && body.company.trim()) return json({ ok: true });

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !emailPattern.test(email)) {
    return json({ message: "Please enter a valid email address." }, 400);
  }

  const apiKey = readEnv("BENCHMARK_API_KEY");
  const apiBaseUrl = readEnv("BENCHMARK_API_BASE_URL")?.replace(/\/$/, "");
  const listId = readEnv("BENCHMARK_LIST_ID");
  const contactStructureId =
    readEnv("BENCHMARK_CONTACT_STRUCTURE_ID") || DEFAULT_CONTACT_STRUCTURE_ID;
  if (!apiKey || !apiBaseUrl || !listId) {
    console.error("Benchmark Email environment variables are not fully configured.");
    return json(
      { message: "Newsletter signup is being configured. Please try again soon." },
      503,
    );
  }

  try {
    const response = await fetch(`${apiBaseUrl}/api/contact`, {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        key: email,
        contactStructureId,
        lists: [{ _id: listId, action: "add" }],
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (response.ok) {
      return json({ ok: true, message: "Thanks — you’re on the list." });
    }

    const providerError = await response.json().catch(() => ({}));
    console.error("Benchmark Email contact creation failed:", response.status, providerError);
    if (response.status === 400 || response.status === 409 || response.status === 422) {
      return json(
        { message: "This email could not be added. It may already be on the list." },
        400,
      );
    }
    return json({ message: "Unable to subscribe right now. Please try again later." }, 502);
  } catch (error) {
    console.error("Benchmark Email request failed:", error);
    return json({ message: "Unable to subscribe right now. Please try again later." }, 502);
  }
};
