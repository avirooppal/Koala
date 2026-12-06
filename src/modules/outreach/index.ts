import nodemailer from "nodemailer";
import { db } from "@/db";
import { outreachEvents, outreachItems, settings } from "@/db/schema";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";

export async function sendTestEmailToUser(input: {
  recipientEmail?: string;
  subject: string;
  body: string;
  founderName: string;
  startupName: string;
}): Promise<{ messageId: string; recipient: string }> {
  let smtpHost = process.env.SMTP_HOST || "localhost";
  let smtpPort = Number(process.env.SMTP_PORT || 1025);
  let testRecipient =
    input.recipientEmail ||
    process.env.TEST_RECIPIENT_EMAIL ||
    "you@localhost";

  try {
    const hostRow = db.select().from(settings).where(eq(settings.key, "smtpHost")).get();
    if (hostRow?.value) smtpHost = hostRow.value;
    const portRow = db.select().from(settings).where(eq(settings.key, "smtpPort")).get();
    if (portRow?.value) smtpPort = Number(portRow.value);
    if (!input.recipientEmail) {
      const recRow = db
        .select()
        .from(settings)
        .where(eq(settings.key, "testRecipientEmail"))
        .get();
      if (recRow?.value) testRecipient = recRow.value;
    }
  } catch {
    // Use env defaults
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: false,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
  });

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || "koala-test@localhost",
    to: testRecipient, // SAFETY: Always sends to user's own test address, never to founders
    subject: `[KOALA TEST -> ${input.founderName} @ ${input.startupName}] ${input.subject}`,
    text: `${input.body}\n\n---\n[KOALA DRAFT-ONLY MODE: This test email was sent only to ${testRecipient}, never to ${input.founderName}.]`,
  });

  return { messageId: info.messageId, recipient: testRecipient };
}

export function appendOutreachEvent(
  outreachItemId: string,
  eventType: string,
  payload: Record<string, unknown>
) {
  db.insert(outreachEvents)
    .values({
      id: crypto.randomUUID(),
      outreachItemId,
      eventType,
      payload: JSON.stringify(payload),
      createdAt: new Date().toISOString(),
    })
    .run();
}

export function upsertOutreachItem(input: {
  userId: string;
  founderId: string;
  draftId?: string;
  status?: string;
  notes?: string;
  followUpDays?: number;
}) {
  const now = new Date().toISOString();
  const existing = db
    .select()
    .from(outreachItems)
    .where(eq(outreachItems.founderId, input.founderId))
    .get();

  if (existing) {
    const days = input.followUpDays ?? existing.followUpDays;
    const nextFollowUp = new Date(
      Date.now() + days * 24 * 60 * 60 * 1000
    ).toISOString();

    db.update(outreachItems)
      .set({
        draftId: input.draftId ?? existing.draftId,
        status: input.status ?? existing.status,
        notes: input.notes ?? existing.notes,
        followUpDays: days,
        nextFollowUpAt: nextFollowUp,
        updatedAt: now,
      })
      .where(eq(outreachItems.id, existing.id))
      .run();

    appendOutreachEvent(existing.id, "updated", {
      status: input.status,
      notes: input.notes,
    });
    return existing.id;
  }

  const id = crypto.randomUUID();
  const days = input.followUpDays ?? 4;
  const nextFollowUp = new Date(
    Date.now() + days * 24 * 60 * 60 * 1000
  ).toISOString();

  db.insert(outreachItems)
    .values({
      id,
      userId: input.userId,
      founderId: input.founderId,
      draftId: input.draftId ?? null,
      status: input.status ?? "drafted",
      notes: input.notes ?? "",
      followUpDays: days,
      nextFollowUpAt: nextFollowUp,
      updatedAt: now,
    })
    .run();

  appendOutreachEvent(id, "created", { status: input.status ?? "drafted" });
  return id;
}
