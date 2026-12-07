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
  }), { ALLOWED_ORIGIN: origin, AI: { run: async () => ({ response: "Hello" }) } });

  assert.equal(response.status, 403);
});

test("chat sends Arabic prompts to Workers AI and returns its answer", async () => {
  let model;
  let input;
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
  }), {
    ALLOWED_ORIGIN: origin,
    AI: {
      run: async (selectedModel, options) => {
        model = selectedModel;
        input = options;
        return { response: "مرحباً! كيف يمكنني مساعدتك؟" };
      }
    }
  });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).text, "مرحباً! كيف يمكنني مساعدتك؟");
  assert.equal(model, "@cf/meta/llama-3.1-8b-instruct");
  assert.match(input.messages[0].content, /Modern Standard Arabic/);
  assert.equal(input.messages[1].content, "اشرح الجاذبية");
});

test("chat reports when the Workers AI binding is missing", async () => {
  const response = await worker.fetch(new Request("https://api.example.com/api/chat", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
  }), { ALLOWED_ORIGIN: origin });

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Workers AI/);
});
