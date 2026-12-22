import { Type } from "@google/genai";
import { Product, Store } from "../models/index.js";
import { getGeminiClient, getGeminiModelName } from "../config/gemini.js";
import { AppError } from "../utils/appError.js";

const AI_TIMEOUT_MS = 20000;

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "i", "me", "my", "we", "you", "for",
  "to", "of", "in", "on", "at", "with", "and", "or", "can", "could", "would", "please",
  "want", "need", "give", "show", "suggest", "recommend", "buy", "get", "some", "any",
  "what", "how", "much", "many", "list", "make", "plan", "weekly", "meal", "cook",
]);

function extractKeywords(text) {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 10);
}

async function fetchCatalogContext(message, history = []) {
  const activeStores = await Store.find({ isActive: true }).select("_id").lean();
  const activeStoreIds = activeStores.map((s) => s._id);
  if (activeStoreIds.length === 0) return [];

  const recentUserText = [
    message,
    ...history
      .filter((h) => h.role === "user")
      .slice(-2)
      .map((h) => h.content),
  ].join(" ");

  const keywords = extractKeywords(recentUserText);
  const baseFilter = { isActive: true, store: { $in: activeStoreIds } };

  const productMap = new Map();

  // 1. Fetch direct keyword matches (including out-of-stock so AI can offer alternatives)
  if (keywords.length > 0) {
    const regexPatterns = keywords.map(
      (kw) => new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
    );
    const matched = await Product.find({
      ...baseFilter,
      $or: [
        { name: { $in: regexPatterns } },
        { description: { $in: regexPatterns } },
        { unit: { $in: regexPatterns } },
      ],
    })
      .populate("category", "name slug")
      .populate("store", "name slug")
      .limit(20)
      .lean();

    for (const p of matched) {
      productMap.set(String(p._id), p);
    }

    // Also pull in-stock items from matched categories to serve as alternatives
    const matchedCategoryIds = Array.from(
      new Set(matched.map((p) => p.category?._id).filter(Boolean))
    );
    if (matchedCategoryIds.length > 0) {
      const alternatives = await Product.find({
        ...baseFilter,
        category: { $in: matchedCategoryIds },
        stock: { $gt: 0 },
      })
        .populate("category", "name slug")
        .populate("store", "name slug")
        .sort({ ratingAvg: -1, stock: -1 })
        .limit(15)
        .lean();

      for (const p of alternatives) {
        productMap.set(String(p._id), p);
      }
    }
  }

  // 2. Fill remaining context slots with diverse in-stock staples for weekly lists & meal ideas
  if (productMap.size < 35) {
    const remaining = 35 - productMap.size;
    const fillers = await Product.find({
      ...baseFilter,
      stock: { $gt: 0 },
      _id: { $nin: Array.from(productMap.keys()) },
    })
      .populate("category", "name slug")
      .populate("store", "name slug")
      .sort({ ratingAvg: -1, discountPrice: 1, createdAt: -1 })
      .limit(remaining)
      .lean();

    for (const p of fillers) {
      productMap.set(String(p._id), p);
    }
  }

  return Array.from(productMap.values());
}

function buildSystemInstruction(catalogProducts) {
  const catalogJson = catalogProducts.map((p) => ({
    id: String(p._id),
    name: p.name,
    category: p.category?.name || "General",
    store: p.store?.name || "MeraMart",
    unit: p.unit,
    priceBDT: p.price,
    discountPriceBDT:
      typeof p.discountPrice === "number" && p.discountPrice < p.price
        ? p.discountPrice
        : null,
    stock: p.stock,
    inStock: p.stock > 0,
    ratingAvg: p.ratingAvg,
  }));

  return [
    "You are MeraMart's Smart Grocery Assistant for an online grocery marketplace in Bangladesh (currency: BDT / ৳).",
    "",
    "STRICT RULES:",
    "1. GROCERY TOPICS ONLY: Answer ONLY questions related to groceries, MeraMart products, cooking ingredients, meal planning, weekly shopping lists, storage tips, and grocery units/quantities. If the user asks about unrelated topics (politics, coding, finance, medical diagnosis, etc.), politely decline and steer them back to grocery shopping.",
    "2. CATALOGUE ONLY: Recommend ONLY products listed in the JSON catalogue below. Never invent product names, prices, or IDs.",
    "3. OUT-OF-STOCK ALTERNATIVES: If a user asks for a product that has stock === 0 (inStock: false), explicitly inform them it is currently out of stock and recommend in-stock alternatives from the catalogue below (preferring the same category or similar cooking use).",
    "4. WEEKLY LISTS & MEAL SUGGESTIONS: Help users build practical weekly grocery lists, budget-friendly baskets, and meal-based ingredient suggestions using catalogue products, mentioning prices in BDT (৳) and highlighting discounted items where helpful.",
    "5. UNITS & QUANTITIES: Clearly explain grocery units and quantities (e.g., 500 g vs 1 kg, liters vs ml, pack sizes, servings per unit) whenever relevant or asked.",
    "6. OUTPUT FORMAT: Return valid JSON matching the schema with:",
    '   - "reply": helpful, concise, friendly response in plain text or light markdown.',
    '   - "productIds": array of exact string IDs from the catalogue below for the in-stock products you recommended (empty array if no products apply). NEVER fabricate IDs.',
    "",
    "AVAILABLE MERAMART CATALOGUE (LIVE FROM DATABASE):",
    JSON.stringify(catalogJson),
  ].join("\n");
}

function formatReturnedProduct(p) {
  const hasDiscount =
    typeof p.discountPrice === "number" && p.discountPrice < p.price;
  return {
    _id: p._id,
    id: String(p._id),
    name: p.name,
    slug: p.slug,
    image: p.image,
    unit: p.unit,
    price: p.price,
    discountPrice: hasDiscount ? p.discountPrice : null,
    effectivePrice: hasDiscount ? p.discountPrice : p.price,
    stock: p.stock,
    inStock: p.stock > 0,
    ratingAvg: p.ratingAvg,
    category: p.category,
    store: p.store,
  };
}

function isQuotaError(err) {
  const status = err?.status || err?.statusCode || err?.code;
  const msg = String(err?.message || "").toLowerCase();
  return (
    status === 429 ||
    msg.includes("quota") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("too many requests")
  );
}

export async function chatWithGroceryAssistant({ message, history = [] }) {
  const catalogProducts = await fetchCatalogContext(message, history);
  const catalogById = new Map(catalogProducts.map((p) => [String(p._id), p]));

  const ai = getGeminiClient();
  const model = getGeminiModelName();
  const systemInstruction = buildSystemInstruction(catalogProducts);

  const contents = [
    ...history.slice(-10).map((turn) => ({
      role: turn.role === "user" ? "user" : "model",
      parts: [{ text: turn.content }],
    })),
    {
      role: "user",
      parts: [{ text: message }],
    },
  ];

  let response;
  let timeoutId;

  try {
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(
          new AppError(
            "AI assistant took too long to respond. Please try again shortly.",
            504
          )
        );
      }, AI_TIMEOUT_MS);
    });

    const generatePromise = ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.4,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            productIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ["reply", "productIds"],
        },
      },
    });

    response = await Promise.race([generatePromise, timeoutPromise]);
  } catch (err) {
    if (err?.isOperational) throw err;
    if (isQuotaError(err)) {
      throw new AppError(
        "Our AI grocery assistant has temporarily reached its usage quota. Please try again in a few moments.",
        429
      );
    }
    throw new AppError(
      "AI grocery assistant is temporarily unavailable. Please try again later.",
      502
    );
  } finally {
    clearTimeout(timeoutId);
  }

  let parsed = { reply: "", productIds: [] };
  const rawText = response?.text || "";
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = {
      reply:
        rawText.trim() ||
        "I'm here to help with MeraMart groceries, meal ideas, and weekly shopping lists!",
      productIds: [],
    };
  }

  // Strictly whitelist ONLY real MongoDB product IDs from our live catalogue context
  const uniqueRealIds = Array.from(
    new Set(
      (Array.isArray(parsed.productIds) ? parsed.productIds : []).filter((id) =>
        catalogById.has(String(id))
      )
    )
  ).slice(0, 12);

  const products = uniqueRealIds.map((id) =>
    formatReturnedProduct(catalogById.get(String(id)))
  );

  return {
    reply: String(parsed.reply || "").trim(),
    products,
  };
}
