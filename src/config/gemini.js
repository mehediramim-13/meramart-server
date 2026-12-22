import { GoogleGenAI } from "@google/genai";
import { env, requireEnv } from "./env.js";

let genaiClient = null;

export function getGeminiClient() {
  if (!genaiClient) {
    const apiKey = requireEnv("GEMINI_API_KEY");
    genaiClient = new GoogleGenAI({ apiKey });
  }
  return genaiClient;
}

export function getGeminiModelName() {
  return env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}
