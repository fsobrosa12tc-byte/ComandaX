export type ModelSource = "gemini" | "groq" | "deterministic";

export interface StructuredRouterOptions {
  systemInstruction: string;
  prompt: string;
  totalTimeoutMs: number;
  temperature?: number;
  maxTokens?: number;
  geminiApiKey?: string;
  groqApiKey?: string;
  fetchFn?: typeof fetch;
}

export interface StructuredRouterResult {
  source: "gemini" | "groq";
  model: string;
  rawJson: unknown;
  latencyMs: number;
}

export const GEMINI_UPSELL_MODEL = "gemini-2.5-flash";
export const GROQ_FAST_MODEL = "llama-3.1-8b-instant";

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const withoutFences = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  return JSON.parse(withoutFences);
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  if (timeoutMs <= 0) {
    throw new Error("AI timeout budget exhausted.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchFn(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiStructured(
  options: StructuredRouterOptions,
  timeoutMs: number
): Promise<StructuredRouterResult> {
  const apiKey = options.geminiApiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY not configured.");
  }

  const fetchFn = options.fetchFn ?? fetch;
  const startedAt = Date.now();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_UPSELL_MODEL}:generateContent?key=${apiKey}`;

  const response = await fetchWithTimeout(
    fetchFn,
    endpoint,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: options.systemInstruction }],
        },
        contents: [{ parts: [{ text: options.prompt }] }],
        generationConfig: {
          temperature: options.temperature ?? 0.25,
          maxOutputTokens: options.maxTokens ?? 320,
          responseMimeType: "application/json",
        },
      }),
    },
    timeoutMs
  );

  if (!response.ok) {
    throw new Error(`Gemini HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Empty Gemini structured response.");
  }

  return {
    source: "gemini",
    model: GEMINI_UPSELL_MODEL,
    rawJson: extractJsonObject(text),
    latencyMs: Date.now() - startedAt,
  };
}

async function callGroqStructured(
  options: StructuredRouterOptions,
  timeoutMs: number
): Promise<StructuredRouterResult> {
  const apiKey = options.groqApiKey ?? process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY not configured.");
  }

  const fetchFn = options.fetchFn ?? fetch;
  const startedAt = Date.now();

  const response = await fetchWithTimeout(
    fetchFn,
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_FAST_MODEL,
        temperature: options.temperature ?? 0.25,
        max_tokens: options.maxTokens ?? 320,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: options.systemInstruction },
          { role: "user", content: options.prompt },
        ],
      }),
    },
    timeoutMs
  );

  if (!response.ok) {
    throw new Error(`Groq HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const text = payload.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error("Empty Groq structured response.");
  }

  return {
    source: "groq",
    model: GROQ_FAST_MODEL,
    rawJson: extractJsonObject(text),
    latencyMs: Date.now() - startedAt,
  };
}

export async function invokeStructuredMultiModel(
  options: StructuredRouterOptions
): Promise<StructuredRouterResult | null> {
  const deadline = Date.now() + options.totalTimeoutMs;
  const geminiBudget = Math.max(
    100,
    Math.floor(options.totalTimeoutMs * 0.55)
  );

  try {
    return await callGeminiStructured(options, geminiBudget);
  } catch {
    // Automatic ultra-fast fallback to Groq within remaining deadline
  }

  const remainingMs = deadline - Date.now();
  if (remainingMs < 80) {
    return null;
  }

  try {
    return await callGroqStructured(options, remainingMs);
  } catch {
    return null;
  }
}
