const MODE_GUIDANCE = {
  Explain: "Explain the topic clearly from fundamentals, give one concrete analogy, then end with one quick check question.",
  "Quiz me": "Ask one question at a time. Wait for the student's answer, grade it briefly, correct mistakes, and then ask the next question.",
  Flashcards: "Turn the topic or notes into 8 to 10 concise flashcards in Q: ... / A: ... format.",
  "Study plan": "Create a realistic day-by-day study plan with short sessions, spaced review, and a final self-test.",
  Summarize: "Summarize the student's notes into key ideas, definitions, and likely exam questions."
};

const requestsByIp = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 12;

function jsonResponse(body, status, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
    headers.Vary = "Origin";
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

function isRateLimited(ip, now) {
  const current = requestsByIp.get(ip);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    requestsByIp.set(ip, { startedAt: now, count: 1 });
    if (requestsByIp.size > 2000) {
      for (const [key, bucket] of requestsByIp) {
        if (now - bucket.startedAt >= RATE_WINDOW_MS) requestsByIp.delete(key);
      }
    }
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT;
}

function validMessages(messages) {
  return Array.isArray(messages)
    && messages.length > 0
    && messages.length <= 16
    && messages[messages.length - 1].role === "user"
    && messages.every((message) =>
      message
      && (message.role === "user" || message.role === "assistant")
      && typeof message.content === "string"
      && message.content.trim().length > 0
      && message.content.length <= 5000
    );
}

function buildSystemPrompt(body) {
  const mode = MODE_GUIDANCE[body.mode] ? body.mode : "Explain";
  const language = body.language === "ar" ? "Arabic" : "English";
  const assistantName = typeof body.assistantName === "string" ? body.assistantName.slice(0, 20) : "J.A.R.V.I.S.";
  const classInfo = body.classInfo && typeof body.classInfo === "object"
    ? body.classInfo
    : null;
  const className = classInfo && typeof classInfo.name === "string"
    ? classInfo.name.slice(0, 100)
    : "";
  const classNotes = classInfo && typeof classInfo.notes === "string"
    ? classInfo.notes.slice(0, 800)
    : "";
  const instructions = [
    `You are ${assistantName}, a friendly, concise study assistant. Reply in ${language}${language === "Arabic" ? " (Modern Standard Arabic)" : ""}.`,
    `Current study mode: ${mode}. ${MODE_GUIDANCE[mode] || MODE_GUIDANCE.Explain}`,
    "Use plain text suitable for being read aloud. Keep answers clear and age-appropriate.",
    body.talk === true ? "This is a spoken conversation: use at most three short sentences and end with one brief follow-up question." : ""
  ];
  if (className) {
    instructions.push(`The student is studying ${className}. Tailor explanations and examples to this class.`);
  }
  if (classNotes) instructions.push(`Student-provided class notes: ${classNotes}`);
  return instructions.filter(Boolean).join("\n");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.ALLOWED_ORIGIN;

    if (url.pathname === "/health" && request.method === "GET") {
      return jsonResponse({ ok: true, configured: Boolean(env.ANTHROPIC_API_KEY) }, 200, origin === allowedOrigin ? origin : null);
    }

    if (url.pathname !== "/api/chat") return jsonResponse({ error: "Not found." }, 404, null);
    if (origin !== allowedOrigin) return jsonResponse({ error: "Origin is not allowed." }, 403, null);
    if (request.method === "OPTIONS") return jsonResponse({}, 204, origin);
    if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, origin);
    if (!env.ANTHROPIC_API_KEY) return jsonResponse({ error: "The AI backend is not configured yet." }, 503, origin);

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > 100_000) return jsonResponse({ error: "Request is too large." }, 413, origin);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (isRateLimited(ip, Date.now())) return jsonResponse({ error: "Too many questions. Please wait a minute and try again." }, 429, origin);

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Request body must be valid JSON." }, 400, origin);
    }
    if (!body || !validMessages(body.messages)) {
      return jsonResponse({ error: "Send up to 16 non-empty user and assistant messages, with a user message last." }, 400, origin);
    }

    let upstream;
    try {
      upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "anthropic-version": "2023-06-01",
          "x-api-key": env.ANTHROPIC_API_KEY
        },
        body: JSON.stringify({
          model: "claude-haiku-5-5",
          max_tokens: 800,
          system: buildSystemPrompt(body),
          messages: body.messages
        })
      });
    } catch {
      return jsonResponse({ error: "Could not connect to the AI service. Please try again." }, 502, origin);
    }

    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : 502;
      return jsonResponse({
        error: upstream.status === 429
          ? "The AI service is busy. Please wait a moment and try again."
          : "The AI service could not answer. Check the backend configuration and try again."
      }, status, origin);
    }

    let result;
    try {
      result = await upstream.json();
    } catch {
      return jsonResponse({ error: "The AI service returned an invalid response." }, 502, origin);
    }
    const text = Array.isArray(result.content)
      ? result.content.filter((part) => part.type === "text").map((part) => part.text).join("").trim()
      : "";
    if (!text) return jsonResponse({ error: "The AI service returned an empty answer. Please try again." }, 502, origin);
    return jsonResponse({ text }, 200, origin);
  }
};
