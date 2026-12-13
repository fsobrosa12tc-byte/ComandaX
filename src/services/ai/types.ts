export type AIProvider = "gemini" | "groq";

export interface AIRequest {
  provider: AIProvider;
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AIResponse {
  provider: AIProvider;
  model: string;
  content: string;
  latencyMs: number;
}
