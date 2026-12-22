import { z } from "zod";

const historyMessageSchema = z.object({
  role: z.enum(["user", "assistant", "model"]),
  content: z.string().trim().min(1).max(2000),
});

export const aiChatSchema = {
  body: z.object({
    message: z
      .string()
      .trim()
      .min(1, "Message is required")
      .max(1500, "Message must be under 1500 characters"),
    history: z.array(historyMessageSchema).max(20).optional().default([]),
  }),
};
