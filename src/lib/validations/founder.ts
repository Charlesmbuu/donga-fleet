import { z } from "zod";

export const founderProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  email: z.string().email(),
  companyName: z.string().trim().min(2).max(120).optional(),
});
