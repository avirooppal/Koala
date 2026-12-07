"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Mail,
  Plus,
  Trash2,
} from "lucide-react";
import {
  composeTemplateInBrowser,
  extractFactsInBrowser,
  parseCvProfileFields,
  scoreMatchInBrowser,
  validateDraftInBrowser,
} from "@/core/engine";
import {
  buildEmlContent,
  buildSelfMailtoLink,
  clearLocalState,
  DEFAULT_STATE,
  loadLocalState,
  saveLocalState,
} from "@/core/storage";
import {
  Fact,
  FactKind,
  KoalaLocalState,
  OpenRole,
  ResponseStatus,
  StaticStartup,
} from "@/core/types";

const STEP_TITLES = [
  "Background",
  "Confirm facts",
  "Matches",
  "Contact and role",
  "Email",
  "Track",
] as const;

const STATUS_BADGE: Record<string, string> = {
  published: "bg-[#4ade80] text-black",
  verified: "bg-[#4ade80] text-black",
  likely: "bg-[#fde047] text-black",
  guessed: "bg-[#fb923c] text-black",
  unknown: "bg-[#e5e7eb] text-black",
};

const RESPONSE_OPTIONS: ResponseStatus[] = [
  "Not yet",
  "Yes, replied",
  "No reply",
  "Meeting booked",
];

export function KoalaApp() {
  const [state, setState] = useState<KoalaLocalState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [startups, setStartups] = useState<StaticStartup[]>([]);
  const [dbGeneratedAt, setDbGeneratedAt] = useState<string>("");
  const [loadingDb, setLoadingDb] = useState(true);
  const [sectorFilter, setSectorFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [emailStatusFilter, setEmailStatusFilter] = useState("");
  const [onlyHiring, setOnlyHiring] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [selectedRole, setSelectedRole] = useState<OpenRole | null>(null);
  const [newFactKind, setNewFactKind] = useState<FactKind>("skill");
  const [newFactValue, setNewFactValue] = useState("");
  const [copiedMsg, setCopiedMsg] = useState("");
  const [parsingCv, setParsingCv] = useState(false);

  const handleCvUpload = async (file: File | null) => {
    if (!file) return;
    setParsingCv(true);
    try {
      const buf = await file.arrayBuffer();
      let text = "";
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".pdf")) {
        const { extractText } = await import("unpdf");
        const res = await extractText(new Uint8Array(buf));
        text = Array.isArray(res.text) ? res.text.join("\n") : String(res.text || "");
      } else if (lower.endsWith(".docx")) {
        const mammoth = await import("mammoth");
        const res = await mammoth.extractRawText({ arrayBuffer: buf });
        text = res.value || "";
      } else {
        text = new TextDecoder().decode(buf);
      }

      const parsed = parseCvProfileFields(text);
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          name: parsed.name || prev.profile.name,
          email: parsed.email || prev.profile.email,
          location: parsed.location || prev.profile.location,
          targetRole: parsed.targetRole || prev.profile.targetRole,
          interests: parsed.interests || prev.profile.interests,
          offer: parsed.offer || prev.profile.offer,
          rawCvText: text,
        },
      }));
    } finally {
      setParsingCv(false);
    }
  };

  useEffect(() => {
    setState(loadLocalState());
    setHydrated(true);
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    fetch(`${basePath}/data/koala-db.json`)
      .then((r) => r.json())
      .then((d) => {
        setStartups(d.startups || []);
        setDbGeneratedAt(d.generatedAt || "");
      })
      .finally(() => setLoadingDb(false));
  }, []);

  useEffect(() => {
    if (hydrated) saveLocalState(state);
  }, [state, hydrated]);

  const rankedPeople = useMemo(() => {
    const list: ReturnType<typeof scoreMatchInBrowser>[] = [];
    for (const s of startups) {
      for (const f of s.founders) {
        list.push(scoreMatchInBrowser(state.profile, state.facts, s, f));
      }
    }
    return list
      .filter((item) => {
        if (!item.passedFit) return false;
        if (sectorFilter && item.startup.sector !== sectorFilter) return false;
        if (cityFilter && item.startup.city !== cityFilter) return false;
        if (stageFilter) {
          if (stageFilter === "YC") {
            if (!item.startup.stage.startsWith("YC")) return false;
          } else if (item.startup.stage !== stageFilter) {
            return false;
          }
        }
        if (emailStatusFilter && item.founder.email.status !== emailStatusFilter) return false;
        if (onlyHiring && (item.startup.openRoles || []).length === 0) return false;
        if (searchQ) {
          const roleTitles = (item.startup.openRoles || []).map((r) => r.title).join(" ");
          const hay = `${item.startup.name} ${item.founder.name} ${item.startup.sector} ${item.startup.city} ${roleTitles}`.toLowerCase();
          if (!hay.includes(searchQ.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => b.score - a.score);
  }, [
    startups,
    state.profile,
    state.facts,
    sectorFilter,
    cityFilter,
    stageFilter,
    emailStatusFilter,
    onlyHiring,
    searchQ,
  ]);

  const selectedEntry = useMemo(
    () => rankedPeople.find((p) => p.founder.id === state.selectedFounderId) || null,
    [rankedPeople, state.selectedFounderId]
  );

  const activeDraft = state.selectedFounderId
    ? state.drafts[state.selectedFounderId]
    : undefined;

  const setStep = (step: number) => setState((prev) => ({ ...prev, step }));

  const handleExtractFacts = () => {
    const extracted = extractFactsInBrowser(state.profile);
    setState((prev) => ({ ...prev, facts: extracted, step: 2 }));
  };

  const handleOpenDraft = (explicitRole?: OpenRole | null) => {
    if (!selectedEntry) return;
    const existing = state.drafts[selectedEntry.founder.id];
    if (!existing || explicitRole) {
      const composed = composeTemplateInBrowser(
        state.profile,
        state.facts,
        selectedEntry.startup,
        selectedEntry.founder,
        explicitRole
      );
      setState((prev) => ({
        ...prev,
        step: 5,
        drafts: {
          ...prev.drafts,
          [selectedEntry.founder.id]: {
            founderId: selectedEntry.founder.id,
            ...composed,
            updatedAt: new Date().toISOString(),
          },
        },
        tracker: {
          ...prev.tracker,
          [selectedEntry.founder.id]:
            prev.tracker[selectedEntry.founder.id] || "Not yet",
        },
      }));
    } else {
      setStep(5);
    }
  };

  const handleDraftChange = (subject: string, body: string) => {
    if (!selectedEntry) return;
    const validation = validateDraftInBrowser(
      body,
      state.facts,
      selectedEntry.startup.name,
      selectedEntry.founder.name,
      selectedEntry.startup.openRoles || []
    );
    setState((prev) => ({
      ...prev,
      drafts: {
        ...prev.drafts,
        [selectedEntry.founder.id]: {
          founderId: selectedEntry.founder.id,
          subject,
          body,
          ...validation,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "koala-my-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearData = () => {
    clearLocalState();
    setState(DEFAULT_STATE);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      {/* Header: Step N of 6 + Back */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b-2 border-black pb-4">
        <div className="flex items-center gap-3">
          <div className="nb-card bg-[#fde047] px-3 py-1 text-xl font-black">
            KOALA
          </div>
          <span className="text-sm font-black uppercase">
            Step {state.step} of 6: {STEP_TITLES[state.step - 1]}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {state.step > 1 && (
            <button
              onClick={() => setStep(state.step - 1)}
              className="nb-btn flex items-center gap-1 bg-white px-3 py-1.5 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          )}
          <button
            onClick={handleExportJson}
            className="nb-btn bg-white px-3 py-1.5 text-xs"
          >
            Export JSON
          </button>
          <button
            onClick={handleClearData}
            className="nb-btn bg-[#fb923c] px-3 py-1.5 text-xs"
          >
            Clear all my data
          </button>
        </div>
      </header>

      {/* STEP 1: BACKGROUND */}
      {state.step === 1 && (
        <section className="nb-card p-6 space-y-4">
          <h1 className="text-xl font-black">Add your background</h1>
          <div className="text-sm">
            <label className="mb-1 block font-bold">
              Upload CV (PDF / DOCX / TXT) — auto-fills form
            </label>
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={(e) => handleCvUpload(e.target.files?.[0] || null)}
              className="nb-input w-full text-xs"
            />
            {parsingCv && (
              <p className="mt-1 text-xs font-bold">Parsing CV in browser...</p>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2 text-sm">
            <div>
              <label className="mb-1 block font-bold">Full Name</label>
              <input
                className="nb-input w-full"
                value={state.profile.name}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, name: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">
                Your Own Email (for self-test mailto)
              </label>
              <input
                className="nb-input w-full"
                value={state.profile.email}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, email: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Target Role</label>
              <input
                className="nb-input w-full"
                value={state.profile.targetRole}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, targetRole: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Preferred City</label>
              <input
                className="nb-input w-full"
                value={state.profile.location}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, location: e.target.value },
                  }))
                }
              />
            </div>
          </div>
          <div className="text-sm">
            <label className="mb-1 block font-bold">
              Interests (comma-separated)
            </label>
            <input
              className="nb-input w-full"
              value={state.profile.interests}
              onChange={(e) =>
                setState((p) => ({
                  ...p,
                  profile: { ...p.profile, interests: e.target.value },
                }))
              }
            />
          </div>
          <div className="text-sm">
            <label className="mb-1 block font-bold">CV Text (or paste)</label>
            <textarea
              rows={5}
              className="nb-input w-full text-xs"
              placeholder="Paste your CV text..."
              value={state.profile.rawCvText}
              onChange={(e) =>
                setState((p) => ({
                  ...p,
                  profile: { ...p.profile, rawCvText: e.target.value },
                }))
              }
            />
          </div>
          <button
            onClick={handleExtractFacts}
            className="nb-btn w-full bg-[#fde047] py-2.5 text-sm"
          >
            Extract Facts & Continue →
          </button>
        </section>
      )}

      {/* STEP 2: CONFIRM FACTS */}
      {state.step === 2 && (
        <section className="nb-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-black">
              Confirm your facts ({state.facts.length})
            </h1>
            <button
              onClick={() => setStep(3)}
              className="nb-btn bg-[#4ade80] px-4 py-2 text-sm"
            >
              Find People →
            </button>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {state.facts.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between border-2 border-black bg-white px-3 py-2 text-sm"
              >
                <div>
                  <span className="nb-badge mr-2 bg-neutral-100">{f.kind}</span>
                  <span className="font-semibold">{f.value}</span>
                  <span className="ml-2 text-xs text-neutral-500">
                    [{f.source}]
                  </span>
                </div>
                <button
                  onClick={() =>
                    setState((p) => ({
                      ...p,
                      facts: p.facts.filter((x) => x.id !== f.id),
                    }))
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <select
              className="nb-input text-xs font-bold"
              value={newFactKind}
              onChange={(e) => setNewFactKind(e.target.value as FactKind)}
            >
              <option value="skill">skill</option>
              <option value="education">education</option>
              <option value="company">company</option>
              <option value="project">project</option>
              <option value="interest">interest</option>
              <option value="location">location</option>
            </select>
            <input
              className="nb-input flex-1 text-xs"
              placeholder="Add fact..."
              value={newFactValue}
              onChange={(e) => setNewFactValue(e.target.value)}
            />
            <button
              onClick={() => {
                if (!newFactValue.trim()) return;
                const item: Fact = {
                  id: `f-manual-${Date.now()}`,
                  kind: newFactKind,
                  value: newFactValue.trim(),
                  source: "manual",
                };
                setState((p) => ({ ...p, facts: [...p.facts, item] }));
                setNewFactValue("");
              }}
              className="nb-btn bg-white px-3 py-1 text-xs"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: PEOPLE */}
      {state.step === 3 && (
        <section className="space-y-4">
          <div className="nb-card p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap gap-2">
              <input
                className="nb-input flex-1 min-w-[200px]"
                placeholder="Search company, founder, open role, city..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
              <select
                className="nb-input font-bold"
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
              >
                <option value="">All Sectors</option>
                <option value="Fintech">Fintech</option>
                <option value="AI/ML">AI/ML</option>
                <option value="SaaS">SaaS</option>
                <option value="DevTools">DevTools</option>
                <option value="Consumer">Consumer</option>
                <option value="HealthTech">HealthTech</option>
                <option value="EdTech">EdTech</option>
                <option value="Climate">Climate</option>
                <option value="Logistics">Logistics</option>
              </select>
              <select
                className="nb-input font-bold"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
              >
                <option value="">All Cities</option>
                <option value="Bengaluru">Bengaluru</option>
                <option value="Mumbai">Mumbai</option>
                <option value="Gurugram">Gurugram</option>
                <option value="Noida">Noida</option>
                <option value="Delhi NCR">Delhi NCR</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Pune">Pune</option>
                <option value="Chennai">Chennai</option>
              </select>
              <select
                className="nb-input font-bold"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
              >
                <option value="">All Stages</option>
                <option value="YC">YC Batch</option>
                <option value="Series A">Series A</option>
                <option value="Series B">Series B</option>
                <option value="Growth">Growth</option>
              </select>
              <select
                className="nb-input font-bold"
                value={emailStatusFilter}
                onChange={(e) => setEmailStatusFilter(e.target.value)}
              >
                <option value="">All Email Status</option>
                <option value="published">Published (HR Sheet)</option>
                <option value="verified">Verified</option>
                <option value="likely">Likely</option>
                <option value="guessed">Guessed</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-black/20">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyHiring}
                    onChange={(e) => setOnlyHiring(e.target.checked)}
                  />
                  Hiring now only (has open ATS roles)
                </label>
                {(sectorFilter || cityFilter || stageFilter || emailStatusFilter || onlyHiring || searchQ) && (
                  <button
                    onClick={() => {
                      setSectorFilter("");
                      setCityFilter("");
                      setStageFilter("");
                      setEmailStatusFilter("");
                      setOnlyHiring(false);
                      setSearchQ("");
                    }}
                    className="underline font-bold"
                  >
                    Clear filters
                  </button>
                )}
              </div>
              <span className="font-mono font-bold">
                Showing {rankedPeople.length} matches
                {dbGeneratedAt ? ` · as of ${dbGeneratedAt.slice(0, 10)}` : ""}
              </span>
            </div>
          </div>

          {loadingDb ? (
            <div className="nb-card p-6 text-sm font-bold">
              Loading static dataset...
            </div>
          ) : rankedPeople.length === 0 ? (
            <div className="nb-card p-8 text-center space-y-3">
              <div className="text-lg font-black">No matching openings right now</div>
              <p className="text-xs text-neutral-700">
                Only companies with open roles that fit your CV skills or target role are shown.
              </p>
              <button
                onClick={() => setStep(2)}
                className="nb-btn bg-[#fde047] px-4 py-2 text-xs"
              >
                ← Edit skills or target role
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {rankedPeople.slice(0, 40).map((item, idx) => (
                <div
                  key={item.founder.id}
                  onClick={() => {
                    setSelectedRole(null);
                    setState((p) => ({
                      ...p,
                      selectedFounderId: item.founder.id,
                      step: 4,
                    }));
                  }}
                  className="nb-card cursor-pointer p-4 hover:bg-[#fef9c3]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="bg-black px-1.5 py-0.5 text-xs font-black text-white">
                          #{idx + 1}
                        </span>
                        <h3 className="text-lg font-black">{item.startup.name}</h3>
                        <span className="text-sm font-semibold text-neutral-600">
                          {item.founder.name} · {item.founder.role}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-700">
                        {item.startup.description}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xl font-black">{item.score}%</div>
                      <span
                        className={`nb-badge ${STATUS_BADGE[item.founder.email.status]}`}
                      >
                        {item.founder.email.status}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.reasons.map((r, i) => (
                      <span
                        key={i}
                        className="border border-black bg-[#fde047] px-2 py-0.5 text-xs font-bold"
                      >
                        {r.label}
                      </span>
                    ))}
                    <span className="border border-black bg-neutral-100 px-2 py-0.5 text-xs">
                      {item.startup.sector} · {item.startup.stage} · {item.startup.city}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* STEP 4: PROFILE */}
      {state.step === 4 && selectedEntry && (
        <section className="nb-card p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-black">{selectedEntry.founder.name}</h1>
              <p className="text-sm font-bold text-neutral-700">
                {selectedEntry.founder.role} @ {selectedEntry.startup.name}
              </p>
            </div>
            <span
              className={`nb-badge ${STATUS_BADGE[selectedEntry.founder.email.status]}`}
            >
              {selectedEntry.founder.email.status}
            </span>
          </div>
          <p className="text-sm">{selectedEntry.founder.bio}</p>
          <div className="border-t-2 border-black pt-3 text-xs space-y-1">
            <div>
              <strong>Company:</strong> {selectedEntry.startup.description}
            </div>
            <div>
              <strong>Sector / City:</strong> {selectedEntry.startup.sector} ·{" "}
              {selectedEntry.startup.city}
            </div>
            <div>
              <strong>HR Contact Email (plain text, Draft only — nothing is sent to HR):</strong>{" "}
              <span className="font-mono font-bold">
                {state.localHrUnmask?.[selectedEntry.startup.domain]?.email ||
                  selectedEntry.founder.email.address}
              </span>{" "}
              <span className="text-neutral-600">
                ({selectedEntry.founder.email.confidence}% · {selectedEntry.founder.email.method})
              </span>
            </div>
            <div className="pt-1">
              <label className="text-[11px] font-bold block mb-1">
                Unmask full HR emails locally (import your HR sheet CSV — stays on this device only):
              </label>
              <input
                type="file"
                accept=".csv"
                className="nb-input text-[11px] py-1"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const txt = await f.text();
                  const lines = txt.split(/\r?\n/).filter(Boolean);
                  if (lines.length < 2) return;
                  const hdr = lines[0].split(",").map((s) => s.replace(/^"|"$/g, "").trim());
                  const iEmail = hdr.indexOf("Email");
                  const iName = hdr.indexOf("Full Name");
                  const iShort = hdr.indexOf("Company Website Short");
                  const map: Record<string, { name: string; email: string }> = {};
                  for (let i = 1; i < lines.length; i++) {
                    const cols = lines[i].split(",").map((s) => s.replace(/^"|"$/g, "").trim());
                    const em = (cols[iEmail] || "").toLowerCase();
                    const dom = (cols[iShort] || em.split("@")[1] || "")
                      .toLowerCase()
                      .replace(/^https?:\/\//, "")
                      .replace(/^www\./, "")
                      .split("/")[0];
                    if (dom && em.includes("@") && !map[dom]) {
                      map[dom] = { name: cols[iName] || "", email: em };
                    }
                  }
                  setState((p) => ({ ...p, localHrUnmask: map }));
                }}
              />
            </div>
            {selectedEntry.founder.email.trace && (
              <div className="mt-2 border-2 border-black bg-neutral-50 p-3 space-y-2">
                <div className="font-black uppercase text-[11px]">
                  How Koala discovered &amp; verified this email (₹0 offline pipeline)
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                  <span className="border border-black bg-white px-1.5 py-0.5">
                    MX: {selectedEntry.founder.email.trace.mailProvider}
                  </span>
                  <span className={`border border-black px-1.5 py-0.5 ${selectedEntry.founder.email.trace.hasSpf ? "bg-[#4ade80]" : "bg-neutral-200"}`}>
                    SPF: {selectedEntry.founder.email.trace.hasSpf ? "PASS" : "NONE"}
                  </span>
                  <span className={`border border-black px-1.5 py-0.5 ${selectedEntry.founder.email.trace.hasDmarc ? "bg-[#4ade80]" : "bg-neutral-200"}`}>
                    DMARC: {selectedEntry.founder.email.trace.hasDmarc ? "PASS" : "NONE"}
                  </span>
                  <span className={`border border-black px-1.5 py-0.5 ${selectedEntry.founder.email.trace.gravatarMatch ? "bg-[#4ade80] font-bold" : "bg-white"}`}>
                    Gravatar HTTPS: {selectedEntry.founder.email.trace.gravatarMatch ? "VERIFIED (HTTP 200)" : "No avatar"}
                  </span>
                  <span className="border border-black bg-neutral-200 px-1.5 py-0.5">
                    SMTP Port 25: {selectedEntry.founder.email.trace.smtpProbe}
                  </span>
                </div>
                <div className="space-y-1">
                  {selectedEntry.founder.email.trace.candidates.map((c) => (
                    <div key={c.address} className="flex items-center justify-between text-[11px] font-mono border-t border-black/15 pt-1">
                      <span>
                        <strong>{c.address}</strong>{" "}
                        <span className="text-neutral-500">({c.pattern})</span>
                      </span>
                      <span className={`nb-badge ${STATUS_BADGE[c.status] || "bg-neutral-200"}`}>
                        {c.status} {c.confidence}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="text-neutral-500">
              <strong>Source:</strong> {selectedEntry.startup.provenance}
            </div>
            {dbGeneratedAt && (
              <div className="text-neutral-500">
                <strong>Data as of:</strong> {dbGeneratedAt.slice(0, 10)}
              </div>
            )}
          </div>

          {(selectedEntry.startup.openRoles || []).length > 0 && (
            <div className="border-t-2 border-black pt-3 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase">
                  Open roles now ({selectedEntry.startup.openRoles!.length}) — click a role for details
                </h2>
                <span className="text-[11px] font-mono text-neutral-600">
                  ATS: {selectedEntry.startup.atsBoard?.provider} · as of{" "}
                  {dbGeneratedAt ? dbGeneratedAt.slice(0, 10) : "latest run"}
                </span>
              </div>
              <div className="max-h-52 overflow-y-auto space-y-1.5">
                {selectedEntry.startup.openRoles!.slice(0, 15).map((role) => {
                  const isSel =
                    selectedRole?.externalId === role.externalId &&
                    selectedRole?.source === role.source;
                  return (
                    <div
                      key={`${role.source}:${role.externalId}`}
                      onClick={() => setSelectedRole(role)}
                      className={`flex cursor-pointer items-center justify-between border-2 border-black px-2.5 py-2 text-xs ${
                        isSel ? "bg-[#fde047]" : "bg-neutral-50 hover:bg-[#fef9c3]"
                      }`}
                    >
                      <div>
                        <span className="font-black">{role.title}</span>
                        <span className="ml-2 text-neutral-700">
                          {role.team} · {role.location}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-neutral-600">
                        seen {role.lastSeen.slice(0, 10)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {selectedRole && (
                <div className="nb-card bg-[#fef9c3] p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-black">{selectedRole.title}</div>
                      <div className="font-semibold text-neutral-700">
                        {selectedEntry.startup.name} · {selectedRole.team} · {selectedRole.location}
                      </div>
                    </div>
                    <span className="nb-badge bg-white">{selectedRole.source}</span>
                  </div>
                  <div className="font-mono text-[11px] text-neutral-700 space-y-0.5">
                    <div>
                      Posted: {selectedRole.postedAt ? selectedRole.postedAt.slice(0, 10) : "N/A"} · Last verified: {selectedRole.lastSeen.slice(0, 10)}
                    </div>
                    <div>
                      Contact ({selectedEntry.founder.role}):{" "}
                      <strong>{selectedEntry.founder.name}</strong> &lt;{selectedEntry.founder.email.address}&gt; ({selectedEntry.founder.email.status})
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={selectedRole.url}
                      target="_blank"
                      rel="noreferrer"
                      className="nb-btn bg-white px-3 py-1.5 text-xs"
                    >
                      View Original Listing ↗
                    </a>
                    <button
                      onClick={() => handleOpenDraft(selectedRole)}
                      className="nb-btn bg-[#4ade80] px-3 py-1.5 text-xs"
                    >
                      Draft Personalised Email for this Role →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            onClick={() => handleOpenDraft(selectedRole)}
            className="nb-btn w-full bg-[#4ade80] py-2.5 text-sm"
          >
            Draft Personalised Email →
          </button>
        </section>
      )}

      {/* STEP 5: EMAIL */}
      {state.step === 5 && selectedEntry && activeDraft && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="nb-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">Review & Edit Email</h2>
              <span
                className={`nb-badge ${
                  activeDraft.wordCount <= 150 ? "bg-[#4ade80]" : "bg-[#fb923c]"
                }`}
              >
                {activeDraft.wordCount} words
              </span>
            </div>

            {activeDraft.unsupportedClaims.length > 0 && (
              <div className="border-2 border-black bg-[#fb923c] p-3 text-xs font-bold">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Unsupported claim warning:
                </div>
                <ul className="mt-1 list-disc pl-5 font-normal">
                  {activeDraft.unsupportedClaims.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeDraft.bannedPhrases && activeDraft.bannedPhrases.length > 0 && (
              <div className="border-2 border-black bg-[#fb923c] p-3 text-xs font-bold">
                Banned generic opener detected:{" "}
                {activeDraft.bannedPhrases.join(", ")}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold uppercase">
                Subject
              </label>
              <input
                className="nb-input w-full text-sm font-semibold"
                value={activeDraft.subject}
                onChange={(e) =>
                  handleDraftChange(e.target.value, activeDraft.body)
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">
                Body
              </label>
              <textarea
                rows={9}
                className="nb-input w-full text-sm"
                value={activeDraft.body}
                onChange={(e) =>
                  handleDraftChange(activeDraft.subject, e.target.value)
                }
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={buildSelfMailtoLink(
                  state.profile.email,
                  activeDraft.subject,
                  activeDraft.body
                )}
                className="nb-btn flex items-center gap-1.5 bg-[#fde047] px-3 py-2 text-xs"
              >
                <Mail className="h-3.5 w-3.5" /> Open in my mail app
              </a>
              <button
                onClick={() => {
                  const eml = buildEmlContent(
                    state.profile.email,
                    activeDraft.subject,
                    activeDraft.body
                  );
                  const blob = new Blob([eml], { type: "message/rfc822" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `koala-draft-${selectedEntry.startup.domain}.eml`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="nb-btn flex items-center gap-1.5 bg-white px-3 py-2 text-xs"
              >
                <Download className="h-3.5 w-3.5" /> Download .eml
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(
                    `Subject: ${activeDraft.subject}\n\n${activeDraft.body}`
                  );
                  setCopiedMsg("Copied!");
                  setTimeout(() => setCopiedMsg(""), 2000);
                }}
                className="nb-btn flex items-center gap-1.5 bg-white px-3 py-2 text-xs"
              >
                <Copy className="h-3.5 w-3.5" /> {copiedMsg || "Copy"}
              </button>
              <button
                onClick={() => setStep(6)}
                className="nb-btn bg-[#4ade80] px-3 py-2 text-xs"
              >
                Next: Track →
              </button>
            </div>
          </section>

          <section className="nb-card p-5 space-y-2">
            <h3 className="text-lg font-black">Backing Facts</h3>
            {selectedEntry.matchedRole && (
              <div
                className={`border-2 border-black p-2 text-xs ${
                  activeDraft.usedFactIds.includes(
                    `role:${selectedEntry.matchedRole.source}:${selectedEntry.matchedRole.externalId}`
                  )
                    ? "bg-[#4ade80]"
                    : "bg-white"
                }`}
              >
                <div className="flex justify-between font-bold uppercase">
                  <span>OPEN ROLE ({selectedEntry.matchedRole.source})</span>
                  {activeDraft.usedFactIds.includes(
                    `role:${selectedEntry.matchedRole.source}:${selectedEntry.matchedRole.externalId}`
                  ) && (
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Cited
                    </span>
                  )}
                </div>
                <div className="font-semibold">
                  {selectedEntry.matchedRole.title}
                </div>
                <div className="text-[11px] text-neutral-600 truncate">
                  {selectedEntry.matchedRole.url}
                </div>
              </div>
            )}
            {state.facts.map((f) => {
              const used = activeDraft.usedFactIds.includes(f.id);
              return (
                <div
                  key={f.id}
                  className={`border-2 border-black p-2 text-xs ${
                    used ? "bg-[#4ade80]" : "bg-white"
                  }`}
                >
                  <div className="flex justify-between font-bold uppercase">
                    <span>{f.kind}</span>
                    {used && (
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Cited
                      </span>
                    )}
                  </div>
                  <div className="font-semibold">{f.value}</div>
                  <div className="text-[11px] text-neutral-600">{f.source}</div>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* STEP 6: TRACK */}
      {state.step === 6 && (
        <section className="nb-card p-6 space-y-4">
          <h2 className="text-xl font-black">Outreach Tracker</h2>
          {Object.keys(state.drafts).length === 0 ? (
            <div className="border-2 border-dashed border-black p-6 text-center text-sm">
              No drafts yet.
            </div>
          ) : (
            <div className="space-y-2">
              {Object.keys(state.drafts).map((fid) => {
                const person = rankedPeople.find((p) => p.founder.id === fid);
                return (
                  <div
                    key={fid}
                    className="flex flex-wrap items-center justify-between gap-3 border-2 border-black bg-white p-3 text-xs"
                  >
                    <div>
                      <div className="font-black text-sm">
                        {person?.founder.name || fid}
                      </div>
                      <div className="text-neutral-600">
                        {person?.startup.name || ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">Did they respond?</span>
                      <select
                        className="nb-input py-1 text-xs font-bold"
                        value={state.tracker[fid] || "Not yet"}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            tracker: {
                              ...p.tracker,
                              [fid]: e.target.value as ResponseStatus,
                            },
                          }))
                        }
                      >
                        {RESPONSE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
