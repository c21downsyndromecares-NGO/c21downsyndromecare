import { z } from "zod";
import { donationChannels, isCurrency } from "./donation-config";

export const donationInitializeSchema = z.strictObject({
  amount: z.number().int().positive(),
  currency: z.string().refine(isCurrency),
  frequency: z.enum(["one-time", "monthly"]).optional(),
  recurring: z.boolean().optional(),
  interval: z.literal("monthly").optional(),
  channel: z.enum(donationChannels),
  anonymous: z.boolean(),
  fullName: z.string().trim().max(120).optional(),
  email: z.email().max(254),
  turnstileToken: z.string().min(1).max(2048),
}).superRefine((input, ctx) => {
  const monthly = input.frequency ? input.frequency === "monthly" : input.recurring === true;
  if ((input.recurring !== undefined && input.recurring !== monthly) || (input.interval && !monthly)) {
    ctx.addIssue({ code: "custom", message: "Donation frequency and recurring options do not match." });
  }
}).transform(({ recurring, interval, frequency, ...input }) => {
  void interval;
  return { ...input, frequency: frequency ?? (recurring ? "monthly" as const : "one-time" as const) };
});
