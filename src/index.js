async function proxyToGas(request, baseUrl, overrideParams = null, forceTextType = null) {
  if (!baseUrl) {
    return new Response(JSON.stringify({ ok: false, error: "MD_API_URL secret not configured" }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
  const incoming = new URL(request.url);
  const target = new URL(baseUrl);
  if (overrideParams) {
    for (const [k, v] of Object.entries(overrideParams)) target.searchParams.set(k, v);
  } else {
    for (const [k, v] of incoming.searchParams.entries()) target.searchParams.append(k, v);
  }


  const init = { method: request.method, redirect: "follow" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.text();
    init.headers = { "Content-Type": "text/plain;charset=utf-8" };
  }
  const upstream = await fetch(target.toString(), init);
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: {
      "Content-Type": forceTextType || upstream.headers.get("Content-Type") || "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*"
    }
  });
}


export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;


    // 1. Public API proxy (no login whatsoever)
    if (pathname === "/api/md") {
      return proxyToGas(request, env.MD_API_URL);
    }


    // 2. Direct Rentry-style raw Markdown endpoint: /<path>/raw
    if (pathname.endsWith("/raw") && pathname.length > 5) {
      const slugPath = pathname.slice(1, -4);
      const fresh = url.searchParams.get("fresh") === "1" ? "1" : "0";
      return proxyToGas(
        new Request(request.url, { method: "GET" }),
        env.MD_API_URL,
        { action: "raw", path: slugPath, fresh },
        "text/markdown; charset=utf-8"
      );
    }


    // 3. Static assets with SPA fallback so /slug and /slug/sub-link load cleanly
    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status !== 404) return assetRes;


    const indexUrl = new URL("/index.html", request.url);
    return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
  }
};
