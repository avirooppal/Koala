"use client";

import { useState } from "react";
import { CheckCircle2, Plus, Trash2, Upload } from "lucide-react";
import { ExpTier, Fact, FactKind, UserProfile } from "@/core/types";

interface BackgroundWorkspaceProps {
  profile: UserProfile;
  facts: Fact[];
  matchingCount: number;
  parsingCv: boolean;
  uploadedFileName: string;
  onProfileChange: (patch: Partial<UserProfile>) => void;
  onCvUpload: (file: File | null) => void;
  onExtractFacts: () => void;
  onFactsChange: (facts: Fact[]) => void;
  onContinue: () => void;
}

const EXP_TIERS: ExpTier[] = ["0-1 yr", "1-3 yrs", "3-5 yrs", "5+ yrs"];
const QUICK_ROLES = ["Full-Stack", "Backend", "AI / ML", "Frontend", "Product"];
const CITIES = ["Remote", "Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Kolkata"];

export function BackgroundWorkspace({
  profile,
  facts,
  matchingCount,
  parsingCv,
  uploadedFileName,
  onProfileChange,
  onCvUpload,
  onExtractFacts,
  onFactsChange,
  onContinue,
}: BackgroundWorkspaceProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [showRawCv, setShowRawCv] = useState(false);
  const [newFactKind, setNewFactKind] = useState<FactKind>("skill");
  const [newFactValue, setNewFactValue] = useState("");
  const [editingFactId, setEditingFactId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");

  const rawLines = profile.rawCvText.split(/\r?\n/).map((l) => l.trim());
  const getCvLinePreview = (source: string) => {
    const m = source.match(/^CV line (\d+)$/i);
    if (!m) return source;
    const lineText = rawLines[Number(m[1]) - 1];
    return lineText ? `Line ${m[1]}: "${lineText}"` : source;
  };

  // Cold-Email Readiness Meter
  const hasRole = Boolean(profile.targetRole.trim());
  const hasSkillsOrProject = facts.some((f) => f.kind === "skill" || f.kind === "project");
  const hasProof = Boolean((profile.proofLink || "").trim());
  const readinessScore =
    (hasRole ? 35 : 0) + (hasSkillsOrProject ? 40 : 0) + (hasProof ? 25 : 0);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT: Intake Form & Real Drag-and-Drop CV Dropzone */}
      <section className="nb-card lg:col-span-7 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-black">1. Your Background</h1>
          <span className="nb-badge bg-[#fde047] text-[#111111]">
            Readiness: {readinessScore}%
          </span>
        </div>

        {/* Real Drag-and-Drop Dropzone */}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0] || null;
            if (dropped) onCvUpload(dropped);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-black p-5 text-center transition-colors ${
            isDragging
              ? "bg-[#fde047]"
              : uploadedFileName
              ? "bg-[#4ade80]"
              : "bg-[#FFFDF5] hover:bg-[#fef9c3]"
          }`}
        >
          <Upload className="h-6 w-6 text-[#111111]" />
          {parsingCv ? (
            <span className="text-xs font-black">Parsing CV in browser...</span>
          ) : uploadedFileName ? (
            <span className="text-xs font-black">
              ✓ Parsed {uploadedFileName} — {facts.length} facts extracted
            </span>
          ) : (
            <span className="text-xs font-bold">
              Drop your CV here (PDF, DOCX, TXT) or click to browse
            </span>
          )}
          <input
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={(e) => onCvUpload(e.target.files?.[0] || null)}
            className="hidden"
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block font-bold">Full Name</label>
            <input
              className="nb-input w-full"
              placeholder="e.g. Aviroop Das"
              value={profile.name}
              onChange={(e) => onProfileChange({ name: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Your Email (previews &amp; self-test)</label>
            <input
              className="nb-input w-full"
              placeholder="you@gmail.com"
              value={profile.email}
              onChange={(e) => onProfileChange({ email: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <label className="block font-bold">Target Role</label>
            <input
              className="nb-input w-full"
              placeholder="e.g. Founding Full-Stack Engineer"
              value={profile.targetRole}
              onChange={(e) => onProfileChange({ targetRole: e.target.value })}
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onProfileChange({ targetRole: `${r} Engineer` })}
                  className={`border border-black px-2 py-0.5 text-[11px] font-bold ${
                    profile.targetRole.toLowerCase().includes(r.toLowerCase())
                      ? "bg-[#fde047]"
                      : "bg-white hover:bg-neutral-100"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex gap-1 pt-1">
              {EXP_TIERS.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onProfileChange({ expTier: tier })}
                  className={`flex-1 border border-black py-1 text-[11px] font-bold ${
                    (profile.expTier || "0-1 yr") === tier
                      ? "bg-black text-white"
                      : "bg-white"
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-bold">Preferred City</label>
            <div className="flex flex-wrap gap-1.5">
              {CITIES.map((city) => {
                const active = profile.location.toLowerCase().includes(city.toLowerCase());
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => onProfileChange({ location: city })}
                    className={`border border-black px-2 py-0.5 text-xs font-bold ${
                      active ? "bg-[#fde047]" : "bg-white hover:bg-neutral-100"
                    }`}
                  >
                    {active ? `✓ ${city}` : city}
                  </button>
                );
              })}
            </div>
            <input
              className="nb-input w-full text-xs"
              placeholder="Or type another city..."
              value={profile.location}
              onChange={(e) => onProfileChange({ location: e.target.value })}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block font-bold">Skills &amp; Interests</label>
            <input
              className="nb-input w-full"
              placeholder="e.g. Python, TypeScript, RAG, Fintech"
              value={profile.interests}
              onChange={(e) => onProfileChange({ interests: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">
              Proof Link (GitHub / Portfolio / LinkedIn)
            </label>
            <input
              className="nb-input w-full"
              placeholder="https://github.com/yourhandle"
              value={profile.proofLink || ""}
              onChange={(e) => onProfileChange({ proofLink: e.target.value })}
            />
          </div>
        </div>

        <div className="text-xs">
          <button
            type="button"
            onClick={() => setShowRawCv((s) => !s)}
            className="font-bold underline"
          >
            {showRawCv ? "▾ Hide raw CV text" : "▸ Or paste raw CV text manually"}
          </button>
          {showRawCv && (
            <textarea
              rows={4}
              className="nb-input mt-2 w-full text-xs"
              placeholder="Paste your CV text..."
              value={profile.rawCvText}
              onChange={(e) => onProfileChange({ rawCvText: e.target.value })}
            />
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExtractFacts}
            disabled={!profile.rawCvText.trim() && !profile.targetRole.trim() && !profile.interests.trim()}
            className="nb-btn bg-white px-4 py-2.5 text-xs disabled:opacity-50"
          >
            Re-extract Facts
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={!profile.rawCvText.trim() && !profile.targetRole.trim() && facts.length === 0}
            className="nb-btn flex-1 bg-[#fde047] py-2.5 text-sm disabled:opacity-50"
          >
            See {matchingCount > 0 ? `${matchingCount} Matching Roles` : "Matches"} →
          </button>
        </div>
      </section>

      {/* RIGHT: Live Extracted Facts Inspector + Readiness Checklist */}
      <aside className="nb-card lg:col-span-5 p-5 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black">
              Verified Facts ({facts.length})
            </h2>
            <span className="text-[11px] font-mono text-neutral-600">
              Click any fact to edit
            </span>
          </div>

          {/* Cold-Email Readiness Checklist */}
          <div className="border-2 border-black bg-[#FFFDF5] p-3 text-xs space-y-1">
            <div className="font-black uppercase text-[10px] text-neutral-600">
              Cold-Email Readiness
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className={`h-3.5 w-3.5 ${hasRole ? "text-green-700" : "text-neutral-400"}`} />
              <span className={hasRole ? "font-bold" : "text-neutral-500"}>
                Target role set ({profile.expTier || "0-1 yr"})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className={`h-3.5 w-3.5 ${hasSkillsOrProject ? "text-green-700" : "text-neutral-400"}`} />
              <span className={hasSkillsOrProject ? "font-bold" : "text-neutral-500"}>
                Skills or project proof extracted
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className={`h-3.5 w-3.5 ${hasProof ? "text-green-700" : "text-orange-600"}`} />
              <span className={hasProof ? "font-bold" : "text-neutral-600"}>
                {hasProof ? "Proof link ready for email CTA" : "Add GitHub/Portfolio link for +2x replies"}
              </span>
            </div>
          </div>

          {facts.length === 0 ? (
            <div className="border-2 border-dashed border-black p-5 text-center text-xs text-neutral-600">
              Upload a CV or enter your role &amp; skills, then click <strong>Re-extract Facts</strong>.
            </div>
          ) : (
            <div className="max-h-[360px] overflow-y-auto space-y-1.5 pr-1">
              {facts.map((f) => (
                <div
                  key={f.id}
                  title={getCvLinePreview(f.source)}
                  className="flex items-center justify-between gap-2 border-2 border-black bg-white px-2.5 py-1.5 text-xs"
                >
                  {editingFactId === f.id ? (
                    <input
                      autoFocus
                      className="nb-input flex-1 py-0.5 text-xs"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onBlur={() => {
                        if (editingValue.trim()) {
                          onFactsChange(
                            facts.map((x) =>
                              x.id === f.id ? { ...x, value: editingValue.trim() } : x
                            )
                          );
                        }
                        setEditingFactId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      }}
                    />
                  ) : (
                    <div
                      onClick={() => {
                        setEditingFactId(f.id);
                        setEditingValue(f.value);
                      }}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <span className="nb-badge mr-1.5 bg-neutral-100">{f.kind}</span>
                      <span className="font-semibold">{f.value}</span>
                      <span className="ml-1.5 text-[10px] font-mono text-neutral-500">
                        [{f.source}]
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onFactsChange(facts.filter((x) => x.id !== f.id))}
                    className="shrink-0 text-neutral-500 hover:text-red-600"
                    title="Delete fact"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Manual Fact Entry */}
        <div className="flex gap-1.5 pt-2 border-t-2 border-black">
          <select
            className="nb-input py-1 text-xs font-bold"
            value={newFactKind}
            onChange={(e) => setNewFactKind(e.target.value as FactKind)}
          >
            <option value="skill">skill</option>
            <option value="project">project</option>
            <option value="education">education</option>
            <option value="company">company</option>
            <option value="interest">interest</option>
            <option value="location">location</option>
          </select>
          <input
            className="nb-input flex-1 py-1 text-xs"
            placeholder="Add verified fact..."
            value={newFactValue}
            onChange={(e) => setNewFactValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newFactValue.trim()) {
                onFactsChange([
                  ...facts,
                  {
                    id: `f-manual-${Date.now()}`,
                    kind: newFactKind,
                    value: newFactValue.trim(),
                    source: "manual",
                  },
                ]);
                setNewFactValue("");
              }
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (!newFactValue.trim()) return;
              onFactsChange([
                ...facts,
                {
                  id: `f-manual-${Date.now()}`,
                  kind: newFactKind,
                  value: newFactValue.trim(),
                  source: "manual",
                },
              ]);
              setNewFactValue("");
            }}
            className="nb-btn bg-white px-2.5 py-1 text-xs"
            title="Add fact"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </aside>
    </div>
  );
}
