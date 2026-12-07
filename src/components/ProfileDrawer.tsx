"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, ExternalLink, X } from "lucide-react";
import { RankedRoleMatch } from "@/core/engine";
import { HrCompany, OpenRole } from "@/core/types";

interface ProfileDrawerProps {
  match: RankedRoleMatch | null;
  hrCompany?: HrCompany | null;
  dbGeneratedAt: string;
  isShortlisted: boolean;
  onClose: () => void;
  onToggleShortlist: () => void;
  onDraftForFounder: (role: OpenRole) => void;
  onDraftForHr: (company: HrCompany, contact: HrCompany["contacts"][number]) => void;
}

export function ProfileDrawer({
  match,
  hrCompany,
  dbGeneratedAt,
  isShortlisted,
  onClose,
  onToggleShortlist,
  onDraftForFounder,
  onDraftForHr,
}: ProfileDrawerProps) {
  const [contactTab, setContactTab] = useState<"founder" | "hr">("founder");
  const [showVerify, setShowVerify] = useState(false);

  if (!match) return null;

  const { startup, founder, role, score, reasons, scoreBreakdown } = match;
  const openRoles = (startup.openRoles || []).filter((r) => r.status === "open");

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-[500px] overflow-y-auto border-l-4 border-black bg-[#FAF8F2] p-5 space-y-4"
      >
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-black pb-3">
          <div>
            <div className="text-xs font-bold uppercase text-neutral-600">
              {startup.name} · {startup.sector} · {startup.city}
            </div>
            <h2 className="text-xl font-black mt-0.5">{founder.name}</h2>
            <p className="text-xs font-semibold text-neutral-700">{founder.role}</p>
          </div>
          <button
            onClick={onClose}
            className="nb-btn bg-white p-1.5"
            aria-label="Close profile drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Shared-Context Strip ("You x Founder") */}
        <div className="nb-card bg-[#fef9c3] p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-black uppercase text-[11px]">
              You × {startup.name} ({score}% match)
            </span>
            <span className="font-mono text-[10px]">
              Skill +{scoreBreakdown.skillPts} · Sem +{scoreBreakdown.semanticPts} · Fam +{scoreBreakdown.familyPts} · Loc +{scoreBreakdown.locationPts}
              {scoreBreakdown.seniorityPenalty < 0 ? ` · Sen ${scoreBreakdown.seniorityPenalty}` : ""}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {reasons.map((r, i) => (
              <span key={i} className="nb-badge bg-[#4ade80] text-[#111111]">
                {r.label}
              </span>
            ))}
          </div>
        </div>

        {/* Founder vs HR Switcher (when HR contacts exist for this startup) */}
        {hrCompany && hrCompany.contacts.length > 0 && (
          <div className="flex gap-2">
            <button
              onClick={() => setContactTab("founder")}
              className={`nb-btn flex-1 py-1.5 text-xs ${
                contactTab === "founder" ? "bg-[#fde047]" : "bg-white"
              }`}
            >
              Founder ({founder.name.split(" ")[0]})
            </button>
            <button
              onClick={() => setContactTab("hr")}
              className={`nb-btn flex-1 py-1.5 text-xs ${
                contactTab === "hr" ? "bg-[#fde047]" : "bg-white"
              }`}
            >
              HR Team ({hrCompany.contacts.length})
            </button>
          </div>
        )}

        {contactTab === "founder" ? (
          <div className="nb-card p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-neutral-600">
                  Founder Email
                </div>
                <div className="font-mono text-sm font-black truncate">
                  {founder.email.address}
                </div>
              </div>
              <span className="nb-badge bg-[#fde047] shrink-0">
                {founder.email.confidence}% {founder.email.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onToggleShortlist}
                className={`nb-btn flex items-center gap-1 px-3 py-1.5 text-xs ${
                  isShortlisted ? "bg-[#4ade80]" : "bg-white"
                }`}
              >
                {isShortlisted && <Check className="h-3.5 w-3.5" />}
                {isShortlisted ? "Shortlisted" : "+ Shortlist"}
              </button>
              <button
                onClick={() => onDraftForFounder(role)}
                className="nb-btn bg-[#fde047] px-3 py-1.5 text-xs"
              >
                Draft Email →
              </button>
              <a
                href={`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                  `${founder.name} ${startup.name}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="nb-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs"
              >
                LinkedIn <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {/* Collapsible Verification Ladder */}
            <div className="border-t border-black/20 pt-2">
              <button
                onClick={() => setShowVerify((v) => !v)}
                className="flex items-center gap-1 text-[11px] font-bold underline"
              >
                {showVerify ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                Verification method: {founder.email.method}
              </button>
              {showVerify && (
                <div className="mt-2 bg-neutral-100 border border-black p-2 font-mono text-[11px] space-y-1">
                  <div>Source: {founder.provenance}</div>
                  <div>Company hook: {startup.companyHook || startup.description}</div>
                  <div>Data as of: {dbGeneratedAt ? dbGeneratedAt.slice(0, 10) : "latest"}</div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="nb-card p-4 space-y-2 text-xs">
            <div className="font-black uppercase text-[11px]">
              HR Contacts at {startup.name}
            </div>
            {hrCompany?.contacts.map((hr) => (
              <div
                key={hr.id}
                className="flex items-center justify-between gap-2 border-2 border-black bg-white p-2.5"
              >
                <div className="min-w-0">
                  <div className="font-black truncate">{hr.name}</div>
                  <div className="text-neutral-600 truncate">{hr.title}</div>
                  <div className="font-mono font-bold truncate">{hr.email}</div>
                </div>
                <button
                  onClick={() => onDraftForHr(hrCompany, hr)}
                  className="nb-btn bg-[#fde047] px-2.5 py-1 text-xs shrink-0"
                >
                  Draft →
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Company Snapshot */}
        <div className="nb-card p-4 space-y-1.5 text-xs">
          <div className="font-black uppercase text-[11px]">Company Snapshot</div>
          <p className="text-neutral-700">{startup.companyHook || startup.description}</p>
          <div className="font-mono text-[11px] text-neutral-600">
            {startup.stage} · {startup.fundingPublic || startup.sector} ·{" "}
            <a href={startup.website} target="_blank" rel="noreferrer" className="underline">
              {startup.domain}
            </a>
          </div>
        </div>

        {/* Open Roles at Startup */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-black uppercase">Open Roles ({openRoles.length})</span>
            <span className="font-mono text-[10px] text-neutral-500">
              {startup.atsBoard?.provider || "ATS"}
            </span>
          </div>
          <div className="space-y-1.5">
            {openRoles.slice(0, 12).map((r) => (
              <div
                key={`${r.source}:${r.externalId}`}
                className={`flex items-center justify-between gap-2 border-2 border-black p-2.5 text-xs ${
                  r.externalId === role.externalId ? "bg-[#fef9c3]" : "bg-white"
                }`}
              >
                <div className="min-w-0">
                  <div className="font-black truncate">{r.title}</div>
                  <div className="text-neutral-600 text-[11px] truncate">
                    {r.team} · {r.location}
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="nb-btn bg-white px-2 py-1 text-[11px]"
                  >
                    Apply ↗
                  </a>
                  <button
                    onClick={() => onDraftForFounder(r)}
                    className="nb-btn bg-[#4ade80] px-2 py-1 text-[11px]"
                  >
                    Draft
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
