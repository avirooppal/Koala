"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Mail,
  Plus,
  Send,
  Smartphone,
} from "lucide-react";
import {
  analyzeDraftSentences,
  buildSubjectVariants,
  composeBumpEmail,
} from "@/core/engine";
import {
  buildEmlContent,
  buildGmailComposeUrl,
  buildSelfMailtoLink,
} from "@/core/storage";
import {
  DraftRecord,
  Fact,
  OutreachRecord,
  PitchAngle,
  StaticStartup,
  UserProfile,
} from "@/core/types";

interface EmailStudioProps {
  drafts: Record<string, DraftRecord>;
  activeContactId: string;
  facts: Fact[];
  profile: UserProfile;
  startups: StaticStartup[];
  outreach: Record<string, OutreachRecord>;
  onSelectContact: (contactId: string) => void;
  onUpdateDraft: (
    contactId: string,
    patch: { subject?: string; body?: string; angle?: PitchAngle }
  ) => void;
  onRegenerateAngle: (contactId: string, angle: PitchAngle) => void;
  onMarkSent: (contactId: string, via: string) => void;
  onBackToDiscover: () => void;
  onGoToTrack: () => void;
}

const ANGLES: Array<{ id: PitchAngle; label: string; hint: string }> = [
  { id: "role_sniper", label: "Role Sniper", hint: "Ties open role + stack" },
  { id: "project_proof", label: "Project Proof", hint: "Leads with what you built" },
  { id: "ultra_short", label: "50w Ultra-Short", hint: "Direct founder ask" },
];

export function EmailStudio({
  drafts,
  activeContactId,
  facts,
  profile,
  startups,
  outreach,
  onSelectContact,
  onUpdateDraft,
  onRegenerateAngle,
  onMarkSent,
  onBackToDiscover,
  onGoToTrack,
}: EmailStudioProps) {
  const [mobilePreview, setMobilePreview] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [subjectVariantIdx, setSubjectVariantIdx] = useState(0);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const queueIds = useMemo(() => {
    return Object.keys(drafts).sort(
      (a, b) =>
        new Date(drafts[b].updatedAt).getTime() -
        new Date(drafts[a].updatedAt).getTime()
    );
  }, [drafts]);

  const currentId =
    activeContactId && drafts[activeContactId]
      ? activeContactId
      : queueIds[0] || "";
  const activeDraft = currentId ? drafts[currentId] : null;
  const activeRecord = currentId ? outreach[currentId] : null;

  const matchedStartup = useMemo(() => {
    if (!activeDraft) return null;
    return (
      startups.find(
        (s) =>
          s.name.toLowerCase() === (activeDraft.companyName || "").toLowerCase() ||
          s.founders.some((f) => f.id === activeDraft.founderId)
      ) || null
    );
  }, [activeDraft, startups]);

  const sentenceAnalysis = useMemo(() => {
    if (!activeDraft) return [];
    return analyzeDraftSentences(
      activeDraft.body,
      facts,
      activeDraft.companyName || matchedStartup?.name || "",
      activeDraft.contactName || "",
      matchedStartup?.openRoles || []
    );
  }, [activeDraft, facts, matchedStartup]);

  // Ctrl+Enter advances to the next draft in queue
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && queueIds.length > 1) {
        e.preventDefault();
        const idx = queueIds.indexOf(currentId);
        const nextId = queueIds[(idx + 1) % queueIds.length];
        if (nextId) onSelectContact(nextId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [queueIds, currentId, onSelectContact]);

  if (!activeDraft) {
    return (
      <section className="nb-card p-8 text-center space-y-4">
        <h2 className="text-xl font-black">No email drafts yet</h2>
        <p className="text-sm text-[#404040]">
          Shortlist founders or click <strong>Draft Email</strong> on any match in Discover to open the studio.
        </p>
        <button
          type="button"
          onClick={onBackToDiscover}
          className="nb-btn bg-[#fde047] text-sm"
        >
          ← Back to Discover
        </button>
      </section>
    );
  }

  const contactName = activeDraft.contactName || activeRecord?.contactName || "Founder";
  const companyName = activeDraft.companyName || activeRecord?.companyName || "";
  const recipientEmail = activeDraft.email || activeRecord?.email || "";
  const roleTitle = activeDraft.roleTitle || activeRecord?.roleTitle || profile.targetRole || "Engineering";
  const usedSet = new Set(activeDraft.usedFactIds || []);

  const insertFactIntoBody = (fact: Fact) => {
    const snippet =
      fact.kind === "project"
        ? `I also ${fact.value.replace(/^built\s+/i, "built ")}.`
        : fact.kind === "skill"
        ? `I work extensively with ${fact.value}.`
        : `Relevant background: ${fact.value}.`;

    const el = bodyRef.current;
    let nextBody = activeDraft.body;
    if (el && typeof el.selectionStart === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      nextBody =
        activeDraft.body.slice(0, start) +
        (start > 0 && !activeDraft.body[start - 1]?.match(/\s/) ? " " : "") +
        snippet +
        activeDraft.body.slice(end);
    } else {
      const lines = activeDraft.body.split("\n");
      const signOffIdx = lines.findIndex((l) => /^best,?/i.test(l.trim()));
      if (signOffIdx > 0) {
        lines.splice(signOffIdx, 0, snippet, "");
        nextBody = lines.join("\n");
      } else {
        nextBody = `${activeDraft.body}\n\n${snippet}`;
      }
    }
    onUpdateDraft(currentId, { body: nextBody });
  };

  const handleSwapSubject = () => {
    const projectFact = facts.find((f) => f.kind === "project")?.value;
    const { subjectA, subjectB } = buildSubjectVariants(roleTitle, companyName, projectFact);
    const nextIdx = (subjectVariantIdx + 1) % 2;
    setSubjectVariantIdx(nextIdx);
    onUpdateDraft(currentId, { subject: nextIdx === 0 ? subjectA : subjectB });
  };

  const handleLoadBump = () => {
    const bump = composeBumpEmail(contactName, companyName, roleTitle, profile.name);
    onUpdateDraft(currentId, { subject: bump.subject, body: bump.body });
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(
      `To: ${recipientEmail}\nSubject: ${activeDraft.subject}\n\n${activeDraft.body}`
    );
    setCopiedId(currentId);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadEml = () => {
    const eml = buildEmlContent(
      recipientEmail || profile.email || "me@localhost",
      activeDraft.subject,
      activeDraft.body
    );
    const blob = new Blob([eml], { type: "message/rfc822" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${contactName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.eml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const gmailUrl = buildGmailComposeUrl(
    recipientEmail,
    activeDraft.subject,
    activeDraft.body
  );
  const selfMailtoUrl = buildSelfMailtoLink(
    profile.email || "me@localhost",
    `[KOALA TEST -> ${contactName} @ ${companyName}] ${activeDraft.subject}`,
    activeDraft.body
  );

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToDiscover}
          className="nb-btn bg-white text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Discover
        </button>
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="nb-badge bg-white">
            Queue: {queueIds.indexOf(currentId) + 1} / {queueIds.length}
          </span>
          {queueIds.length > 1 && (
            <span className="text-[11px] text-[#525252]">Ctrl+Enter = next draft</span>
          )}
          <button
            type="button"
            onClick={onGoToTrack}
            className="nb-btn bg-[#4ade80] text-xs"
          >
            Track Outreach ({Object.keys(outreach).length}) →
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT RAIL: Multi-Recipient Queue */}
        <aside className="nb-card lg:col-span-3 p-3 space-y-2 h-fit">
          <div className="flex items-center justify-between border-b-2 border-black pb-2">
            <h2 className="text-xs font-black uppercase tracking-wider">
              Batch Queue ({queueIds.length})
            </h2>
          </div>
          <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
            {queueIds.map((id) => {
              const d = drafts[id];
              const rec = outreach[id];
              const isActive = id === currentId;
              const status = rec?.status || "Not yet";
              const dotColor =
                status === "Meeting booked" || status === "Yes, replied"
                  ? "bg-[#4ade80]"
                  : status === "Sent"
                  ? "bg-[#60a5fa]"
                  : "bg-[#fde047]";
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectContact(id)}
                  className={`w-full text-left border-2 border-black p-2.5 transition-transform ${
                    isActive
                      ? "bg-[#fde047] shadow-[3px_3px_0_#111]"
                      : "bg-white hover:bg-[#FFFDF5]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black truncate">
                      {d.contactName || rec?.contactName || id}
                    </span>
                    <span
                      className={`h-2.5 w-2.5 shrink-0 border border-black ${dotColor}`}
                      title={status}
                    />
                  </div>
                  <p className="text-[11px] font-bold text-[#404040] truncate">
                    {d.companyName || rec?.companyName || ""}
                  </p>
                  <p className="text-[10px] font-mono text-[#525252] truncate">
                    {d.wordCount}w · {status}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* CENTER: Editor + Provenance */}
        <section className="nb-card lg:col-span-6 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-black pb-3">
            <div>
              <h2 className="text-lg font-black">
                {contactName} {companyName ? `@ ${companyName}` : ""}
              </h2>
              <p className="text-xs font-mono text-[#404040]">
                To: {recipientEmail || "No email found"} · Role: {roleTitle}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`nb-badge ${
                  activeDraft.wordCount <= 120 ? "bg-[#4ade80]" : "bg-[#fb923c]"
                }`}
              >
                {activeDraft.wordCount} / 120 words
              </span>
              <button
                type="button"
                onClick={() => setMobilePreview((v) => !v)}
                className={`nb-btn px-2 py-1 text-[11px] ${
                  mobilePreview ? "bg-[#fde047]" : "bg-white"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                {mobilePreview ? "Editor" : "360px"}
              </button>
            </div>
          </div>

          {/* Pitch Angle Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            {ANGLES.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onRegenerateAngle(currentId, a.id)}
                title={a.hint}
                className={`border-2 border-black px-2.5 py-1 text-[11px] font-black ${
                  (activeDraft.angle || "role_sniper") === a.id
                    ? "bg-[#111111] text-white"
                    : "bg-white text-[#111111] hover:bg-[#fef9c3]"
                }`}
              >
                {a.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleSwapSubject}
              className="border-2 border-black bg-[#FFFDF5] px-2.5 py-1 text-[11px] font-bold hover:bg-[#fef9c3]"
            >
              Swap Subject A/B
            </button>
            <button
              type="button"
              onClick={handleLoadBump}
              className="border-2 border-black bg-[#FFFDF5] px-2.5 py-1 text-[11px] font-bold hover:bg-[#fef9c3]"
            >
              Day-4 Bump
            </button>
          </div>

          {mobilePreview ? (
            <div className="mx-auto w-[360px] max-w-full border-4 border-black bg-white p-4 shadow-[4px_4px_0_#111] space-y-2">
              <div className="border-b-2 border-black pb-2">
                <p className="text-[10px] font-mono uppercase text-[#525252]">
                  iPhone / Gmail Mobile Preview
                </p>
                <p className="text-sm font-black mt-0.5">{activeDraft.subject}</p>
                <p className="text-[11px] text-[#525252]">To: {recipientEmail}</p>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#111111]">
                {activeDraft.body}
              </pre>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-black uppercase">Subject</label>
                <input
                  className="nb-input w-full text-sm font-bold"
                  value={activeDraft.subject}
                  onChange={(e) =>
                    onUpdateDraft(currentId, { subject: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-black uppercase">Body</label>
                <textarea
                  ref={bodyRef}
                  rows={10}
                  className="nb-input w-full font-sans text-sm leading-relaxed"
                  value={activeDraft.body}
                  onChange={(e) =>
                    onUpdateDraft(currentId, { body: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          {/* Warnings */}
          {(activeDraft.bannedPhrases.length > 0 ||
            activeDraft.unsupportedClaims.length > 0) && (
            <div className="border-2 border-black bg-[#ffedd5] p-3 text-xs space-y-1">
              {activeDraft.bannedPhrases.length > 0 && (
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Generic opener detected: {activeDraft.bannedPhrases.join(", ")}
                </p>
              )}
              {activeDraft.unsupportedClaims.length > 0 && (
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Unverified claim(s): {activeDraft.unsupportedClaims.join(" | ")}
                </p>
              )}
            </div>
          )}

          {/* Sentence-Level Provenance Map */}
          <div className="border-2 border-black bg-[#FFFDF5] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Sentence-Level Fact Provenance
              </span>
              <span className="text-[10px] font-mono text-[#525252]">
                Green = verified · Orange = check claim
              </span>
            </div>
            <div className="space-y-1.5">
              {sentenceAnalysis.map((s, idx) => (
                <div
                  key={idx}
                  className={`border border-black px-2 py-1.5 text-xs ${
                    s.status === "backed"
                      ? "bg-[#dcfce7]"
                      : s.status === "unsupported"
                      ? "bg-[#ffedd5]"
                      : "bg-white"
                  }`}
                >
                  <p className="leading-snug">{s.text}</p>
                  {s.matchedFacts.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {s.matchedFacts.map((mf) => (
                        <span
                          key={mf.id}
                          className="border border-black bg-[#4ade80] px-1.5 py-0.5 text-[10px] font-mono font-bold"
                        >
                          ✓ {mf.source}: {mf.value.slice(0, 32)}
                        </span>
                      ))}
                    </div>
                  )}
                  {s.status === "unsupported" && (
                    <p className="mt-1 text-[10px] font-bold text-[#9a3412]">
                      ⚠ No matching CV fact — add to Background or soften wording
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t-2 border-black">
            <a
              href={gmailUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => onMarkSent(currentId, "Gmail compose")}
              className="nb-btn bg-[#4ade80] text-xs"
            >
              <Send className="h-3.5 w-3.5" /> Open in Gmail & Mark Sent
            </a>
            <a
              href={selfMailtoUrl}
              className="nb-btn bg-[#fde047] text-xs"
            >
              <Mail className="h-3.5 w-3.5" /> Test to Myself
            </a>
            <button
              type="button"
              onClick={handleDownloadEml}
              className="nb-btn bg-white text-xs"
            >
              <Download className="h-3.5 w-3.5" /> .eml
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="nb-btn bg-white text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedId === currentId ? "Copied!" : "Copy"}
            </button>
          </div>
        </section>

        {/* RIGHT PANEL: Click-to-Insert Backing Facts */}
        <aside className="nb-card lg:col-span-3 p-4 space-y-3 h-fit">
          <div className="border-b-2 border-black pb-2">
            <h3 className="text-xs font-black uppercase tracking-wider">
              Click-to-Insert Facts ({facts.length})
            </h3>
            <p className="text-[11px] text-[#525252] mt-0.5">
              Used facts show a green check. Click any unused fact to drop it at your cursor.
            </p>
          </div>

          <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
            {facts.map((fact) => {
              const isUsed = usedSet.has(fact.id);
              return (
                <button
                  key={fact.id}
                  type="button"
                  onClick={() => insertFactIntoBody(fact)}
                  className={`w-full text-left border-2 border-black p-2 text-xs transition-colors ${
                    isUsed
                      ? "bg-[#dcfce7]"
                      : "bg-white hover:bg-[#fef9c3]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono font-bold uppercase text-[#525252]">
                      {fact.kind} · {fact.source}
                    </span>
                    {isUsed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#15803d] shrink-0" />
                    ) : (
                      <Plus className="h-3.5 w-3.5 text-[#111111] shrink-0" />
                    )}
                  </div>
                  <p className="font-bold mt-0.5 leading-snug">{fact.value}</p>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
