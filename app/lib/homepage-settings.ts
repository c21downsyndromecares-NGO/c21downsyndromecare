import { z } from "zod";

export const homepageSettingsSchema = z.object({
  heroTitle: z.string().max(160).optional(),
  heroDescription: z.string().max(1000).optional(),
  missionTitle: z.string().max(160).optional(),
  missionDescription: z.string().max(1000).optional(),
  focusAreas: z.array(z.object({ title: z.string().min(1).max(100), description: z.string().min(1).max(500) })).max(6).optional(),
  familyTitle: z.string().max(160).optional(),
  familyDescription: z.string().max(1000).optional(),
  storiesTitle: z.string().max(160).optional(),
  eventsTitle: z.string().max(160).optional(),
  faqItems: z.array(z.object({ question: z.string().min(1).max(250), answer: z.string().min(1).max(1000) })).max(12).optional(),
}).passthrough();
