import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "./index.js";

const origin = "https://josephhhhghhghgh.github.io";

test("preflight permits the GitHub Pages origin", async () => {
  const response = await worker.fetch(new Request("https://api.example.com/api/chat", {
    method: "OPTIONS",
    headers: { Origin: origin }
  }), { ALLOWED_ORIGIN: origin });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
});

test("chat rejects other origins", async () => {
  const response = await worker.fetch(new Request("https://api.example.com/api/chat", {
    method: "POST",
    headers: { Origin: "https://example.com", "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
  }), { ALLOWED_ORIGIN: origin, ANTHROPIC_API_KEY: "test-key" });

  assert.equal(response.status, 403);
});

test("chat forwards Arabic mode to Claude and returns its answer", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamBody;
  globalThis.fetch = async (_url, options) => {
    upstreamBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ content: [{ type: "text", text: "مرحباً! كيف يمكنني مساعدتك؟" }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const response = await worker.fetch(new Request("https://api.example.com/api/chat", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "CF-Connecting-IP": "192.0.2.10"
      },
      body: JSON.stringify({
        mode: "Explain",
        language: "ar",
        talk: true,
        messages: [{ role: "user", content: "اشرح الجاذبية" }]
      })
    }), { ALLOWED_ORIGIN: origin, ANTHROPIC_API_KEY: "test-key" });

    assert.equal(response.status, 200);
    assert.equal((await response.json()).text, "مرحباً! كيف يمكنني مساعدتك؟");
    assert.match(upstreamBody.system, /Modern Standard Arabic/);
    assert.equal(upstreamBody.model, "claude-haiku-5-5");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
