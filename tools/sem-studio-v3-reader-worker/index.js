const ALLOWED_ORIGINS = new Set([
  "https://lik45885-kk.github.io",
  "https://likangwangyani.online",
]);
const PAGE_LIMIT = 4;
const HTML_LIMIT = 1_500_000;
const TEXT_LIMIT = 24_000;
const RATE_LIMIT = 12;
const RATE_WINDOW_MS = 60_000;
const rateBuckets = new Map();

function corsHeaders(origin) {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function rateLimit(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const minute = Math.floor(now / RATE_WINDOW_MS);
  const key = ip + ":" + minute;
  const count = (rateBuckets.get(key) || 0) + 1;
  rateBuckets.set(key, count);
  if (rateBuckets.size > 5000) {
    for (const entry of rateBuckets.keys()) {
      if (!entry.endsWith(":" + minute)) rateBuckets.delete(entry);
    }
  }
  if (count > RATE_LIMIT) throw new Error("请求过于频繁，请稍后再试");
}

function safeUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || "").trim());
  } catch {
    throw new Error("官网地址格式无效");
  }
  if (url.protocol !== "https:") throw new Error("只允许读取 HTTPS 官网");
  if (url.username || url.password || (url.port && url.port !== "443")) {
    throw new Error("官网地址包含不支持的凭据或端口");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".test") ||
    host === "metadata.google.internal" ||
    host === "metadata" ||
    host.includes(":") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
  ) {
    throw new Error("不允许读取本地地址或 IP 地址");
  }
  url.hash = "";
  return url;
}

async function fetchPublicPage(rawUrl) {
  let current = safeUrl(rawUrl);
  for (let redirects = 0; redirects <= 4; redirects++) {
    const response = await fetch(current.href, {
      method: "GET",
      redirect: "manual",
      headers: {
        "Accept": "text/html,application/xhtml+xml,text/plain;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.7",
      },
      signal: AbortSignal.timeout(15_000),
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("Location");
      if (!location) throw new Error("官网重定向缺少目标地址");
      current = safeUrl(new URL(location, current).href);
      continue;
    }
    if (!response.ok) throw new Error("官网返回 HTTP " + response.status);
    const type = (response.headers.get("Content-Type") || "").toLowerCase();
    if (!type.includes("text/html") && !type.includes("application/xhtml") && !type.includes("text/plain")) {
      throw new Error("该地址没有返回可读网页");
    }
    const html = await readLimited(response, HTML_LIMIT);
    const parsed = parsePage(html, current.href);
    return { ...parsed, url: current.href };
  }
  throw new Error("官网重定向次数过多");
}

async function readLimited(response, limit) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let out = "";
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const remaining = limit - size;
    if (value.byteLength > remaining) {
      out += decoder.decode(value.subarray(0, Math.max(0, remaining)), { stream: true });
      await reader.cancel();
      break;
    }
    size += value.byteLength;
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}

function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|mdash|ndash|hellip);/gi, (match, entity) => {
    const name = entity.toLowerCase();
    if (name[0] === "#") {
      const hex = name[1] === "x";
      const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    }
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…" })[name] || match;
  });
}

function stripHtml(html) {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|iframe|template|nav|footer|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<(br|\/p|\/div|\/section|\/article|\/li|\/h[1-6]|\/tr|\/main)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[\t\r ]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parsePage(html, baseUrl) {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripHtml(titleMatch[1]).slice(0, 240) : "";
  const contentMatch = html.match(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1\s*>/i);
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  const contentHtml = contentMatch?.[2] || bodyMatch?.[1] || html;
  const text = stripHtml(contentHtml).slice(0, TEXT_LIMIT);
  const links = [];
  const anchorRe = /<a\b[^>]*>[\s\S]*?<\/a\s*>/gi;
  let match;
  while ((match = anchorRe.exec(contentHtml)) && links.length < 80) {
    const tag = match[0];
    const href = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!href) continue;
    const label = stripHtml(tag.replace(/^[\s\S]*?>/, "").replace(/<\/a\s*>$/i, ""));
    try {
      const link = new URL(decodeEntities(href[1] || href[2] || href[3] || ""), baseUrl);
      if (link.protocol !== "https:" || link.username || link.password) continue;
      link.hash = "";
      links.push({ url: link.href, label: label.slice(0, 100) });
    } catch {}
  }
  return { title, text, links };
}

function sameSite(hostA, hostB) {
  return hostA === hostB || hostA.endsWith("." + hostB) || hostB.endsWith("." + hostA);
}

function urlKey(raw) {
  const url = new URL(raw);
  url.hash = "";
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.href;
}

function rankLinks(links, rootHost, seen) {
  const signals = /(about|company|product|solution|service|industry|case|customer|technology|business|产品|解决方案|服务|行业|案例|客户|技术|公司|关于|业务)/i;
  return links
    .filter(link => {
      try {
        const u = safeUrl(link.url);
        return sameSite(u.hostname, rootHost) && !seen.has(urlKey(u.href)) && !/\.(?:png|jpe?g|gif|svg|webp|pdf|zip|docx?|xlsx?|pptx?|mp4|css|js)(?:$|\?)/i.test(u.pathname);
      } catch {
        return false;
      }
    })
    .map(link => ({ ...link, score: signals.test(link.url + " " + link.label) ? 2 : 1 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 24);
}

async function crawl(raw, limit) {
  const first = safeUrl(raw);
  const pages = [];
  const errors = [];
  const seen = new Set();
  const discovered = new Set([urlKey(first.href)]);
  const queue = [{ url: first.href }];
  while (queue.length && pages.length < limit) {
    const item = queue.shift();
    try {
      const page = await fetchPublicPage(item.url);
      const key = urlKey(page.url);
      if (seen.has(key)) continue;
      seen.add(key);
      discovered.add(key);
      if (!page.text.trim()) {
        errors.push({ url: page.url, error: "网页正文为空，可能由 JavaScript 动态生成" });
        continue;
      }
      pages.push({ title: page.title, url: page.url, text: page.text });
      for (const link of rankLinks(page.links, first.hostname, discovered)) {
        if (queue.length + pages.length >= limit) break;
        const linkKey = urlKey(link.url);
        if (discovered.has(linkKey)) continue;
        discovered.add(linkKey);
        queue.push(link);
      }
    } catch (error) {
      errors.push({ url: item.url, error: String(error?.message || "读取失败").slice(0, 240) });
    }
  }
  return { pages, errors };
}

export default {
  async fetch(request) {
    const requestUrl = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return json({ error: "来源站点未获允许" }, 403);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (requestUrl.pathname === "/health") {
      return json({ ok: true, service: "SEM Studio official-site reader" }, 200, cors);
    }
    if (requestUrl.pathname !== "/api/crawl") {
      return json({ error: "未找到接口" }, 404, cors);
    }
    if (request.method !== "GET") {
      return json({ error: "仅支持 GET 请求" }, 405, cors);
    }

    try {
      rateLimit(request);
      const target = requestUrl.searchParams.get("url");
      const limit = Math.max(1, Math.min(PAGE_LIMIT, Number(requestUrl.searchParams.get("limit")) || PAGE_LIMIT));
      if (!target) return json({ error: "请提供官网地址" }, 400, cors);
      const result = await crawl(target, limit);
      if (!result.pages.length) return json({ ...result, error: result.errors[0]?.error || "没有读取到官网正文" }, 502, cors);
      return json(result, 200, cors);
    } catch (error) {
      const message = String(error?.message || "读取失败");
      return json({ error: message }, message.includes("频繁") ? 429 : 400, cors);
    }
  },
};