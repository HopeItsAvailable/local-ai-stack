import http from "node:http";

const UPSTREAM = process.env.LM_STUDIO_UPSTREAM || "http://host.docker.internal:1234";
const PORT = Number(process.env.PORT || 1235);

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    let body = Buffer.concat(chunks);

    if (
      req.method === "POST" &&
      req.url?.includes("/chat/completions") &&
      body.length > 0
    ) {
      try {
        const json = JSON.parse(body.toString("utf8"));
        if (Array.isArray(json.messages)) {
          for (const msg of json.messages) {
            if (!msg) continue;
            if (msg.content === null) {
              msg.content = "";
            }
            if (msg.role === "tool" && typeof msg.content === "string" && msg.content.length > 12000) {
              msg.content = msg.content.slice(0, 12000) + "\n...[truncated by lm-proxy to fit context]";
            }
          }
        }
        body = Buffer.from(JSON.stringify(json), "utf8");
      } catch {
        // pass through untouched if not valid JSON
      }
    }

    const headers = { ...req.headers };
    delete headers.host;
    if (body.length > 0) headers["content-length"] = String(body.length);

    let upstreamRes;
    for (let attempt = 1; attempt <= 3; attempt++) {
      upstreamRes = await fetch(`${UPSTREAM}${req.url}`, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
      });
      if (upstreamRes.status < 500 || attempt === 3) break;
      const errSnippet = (await upstreamRes.text()).slice(0, 120).replace(/\s+/g, " ");
      console.warn(`[lm-proxy] attempt ${attempt} got ${upstreamRes.status} (${errSnippet}); retrying in 600ms...`);
      await new Promise((r) => setTimeout(r, 600));
    }

    const outHeaders = {};
    upstreamRes.headers.forEach((v, k) => {
      if (k.toLowerCase() !== "transfer-encoding" && k.toLowerCase() !== "content-encoding") {
        outHeaders[k] = v;
      }
    });
    res.writeHead(upstreamRes.status, outHeaders);

    if (upstreamRes.body) {
      for await (const chunk of upstreamRes.body) {
        res.write(chunk);
      }
    }
    res.end();
  } catch (err) {
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`lm-proxy listening on :${PORT} -> ${UPSTREAM}`);
});
