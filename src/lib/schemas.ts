import { z } from "zod";

export const FactKindSchema = z.enum([
  "education",
  "company",
  "skill",
  "project",
  "interest",
  "location",
]);
export type FactKind = z.infer<typeof FactKindSchema>;

export const FactSchema = z.object({
  id: z.string(),
  kind: FactKindSchema,
  value: z.string().min(1),
  source: z.string().min(1),
});
export type Fact = z.infer<typeof FactSchema>;

export const EmailStatusSchema = z.enum([
  "verified",
  "likely",
  "guessed",
  "unknown",
]);
export type EmailStatus = z.infer<typeof EmailStatusSchema>;

export const OutreachStatusSchema = z.enum([
  "drafted",
  "test_sent",
  "marked_sent",
  "replied",
  "call_booked",
  "closed",
]);
export type OutreachStatus = z.infer<typeof OutreachStatusSchema>;

export const ProfileInputSchema = z.object({
  name: z.string().min(1),
  email: z.string().min(3).includes("@").default("you@localhost"),
  targetRole: z.string().default(""),
  interests: z.string().default(""),
  offer: z.string().default(""),
  location: z.string().default(""),
  rawCvText: z.string().default(""),
});

export const FactPatchSchema = z.object({
  facts: z.array(
    z.object({
      id: z.string().optional(),
      kind: FactKindSchema,
      value: z.string().min(1),
      source: z.string().min(1),
    })
  ),
});

export const ReasonChipSchema = z.object({
  label: z.string(),
  kind: z.string(),
  weight: z.number(),
  userFactId: z.string().optional(),
  founderFactId: z.string().optional(),
});
export type ReasonChip = z.infer<typeof ReasonChipSchema>;

export const DraftGenerateSchema = z.object({
  founderId: z.string().min(1),
});

export const DraftSaveSchema = z.object({
  founderId: z.string().min(1),
  subject: z.string().min(1),
  body: z.string().min(1),
});

export const TestSendSchema = z.object({
  draftId: z.string().min(1),
  recipientEmail: z.string().min(3).includes("@").optional(),
});

export const OutreachUpdateSchema = z.object({
  status: OutreachStatusSchema.optional(),
  notes: z.string().optional(),
  followUpDays: z.number().int().min(1).max(60).optional(),
});

export const SettingsUpdateSchema = z.object({
  llmEnabled: z.boolean().optional(),
  ollamaModel: z.string().optional(),
  testRecipientEmail: z.string().min(3).includes("@").optional(),
  smtpHost: z.string().optional(),
  smtpPort: z.number().int().optional(),
});
