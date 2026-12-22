import { z } from "zod";

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  consent: z.literal(true),
  website: z.string().max(200).optional().default(""),
});
