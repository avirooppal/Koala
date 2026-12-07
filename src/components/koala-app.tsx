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
  const [matchTab, setMatchTab] = useState<"jobs" | "hr">("jobs");
  const [sectorFilter, setSectorFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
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
        if (searchQ) {
          const roleTitles = (item.matchingRoles || []).map((r) => r.title).join(" ");
          const hay = `${item.startup.name} ${item.founder.name} ${item.startup.sector} ${item.startup.city} ${roleTitles}`.toLowerCase();
          if (!hay.includes(searchQ.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => b.score - a.score);
  }, [startups, state.profile, state.facts, sectorFilter, cityFilter, searchQ]);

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

  const handleOpenDraftFor = (
    entry: (typeof rankedPeople)[number],
    explicitRole?: OpenRole | null
  ) => {
    const composed = composeTemplateInBrowser(
      state.profile,
      state.facts,
      entry.startup,
      entry.founder,
      explicitRole || entry.matchedRole
    );
    setState((prev) => ({
      ...prev,
      selectedFounderId: entry.founder.id,
      step: 5,
      drafts: {
        ...prev.drafts,
        [entry.founder.id]: {
          founderId: entry.founder.id,
          ...composed,
          updatedAt: new Date().toISOString(),
        },
      },
      tracker: {
        ...prev.tracker,
        [entry.founder.id]: prev.tracker[entry.founder.id] || "Not yet",
      },
    }));
  };

  const handleOpenDraft = (explicitRole?: OpenRole | null) => {
    if (!selectedEntry) return;
    handleOpenDraftFor(selectedEntry, explicitRole);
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

      {/* STEP 3: MATCHES (Reference-style 3-column card grid + Jobs & Founders / HR Contacts tabs) */}
      {state.step === 3 && (
        <section className="space-y-4">
          {/* Top Mode & Resume Bar */}
          <div className="nb-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-neutral-600">Match my resume against</span>
                <button
                  onClick={() => setMatchTab("jobs")}
                  className={`nb-btn px-3 py-1.5 text-xs ${
                    matchTab === "jobs" ? "bg-[#fde047]" : "bg-white"
                  }`}
                >
                  Jobs &amp; Founders
                </button>
                <button
                  onClick={() => setMatchTab("hr")}
                  className={`nb-btn px-3 py-1.5 text-xs ${
                    matchTab === "hr" ? "bg-[#fde047]" : "bg-white"
                  }`}
                >
                  HR Contacts
                </button>
              </div>
              <button
                onClick={() => setStep(1)}
                className="nb-btn bg-white px-3 py-1.5 text-xs"
              >
                Use a different resume
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/15 text-xs">
              <div className="flex flex-wrap gap-2">
                <input
                  className="nb-input py-1 text-xs min-w-[190px]"
                  placeholder="Search role, company, city..."
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
                <select
                  className="nb-input py-1 text-xs font-bold"
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                >
                  <option value="">Any location</option>
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="Mumbai">Mumbai</option>
                  <option value="Gurugram">Gurugram</option>
                  <option value="Noida">Noida</option>
                  <option value="Pune">Pune</option>
                </select>
                <select
                  className="nb-input py-1 text-xs font-bold"
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                >
                  <option value="">Any sector</option>
                  <option value="AI/ML">AI/ML</option>
                  <option value="Fintech">Fintech</option>
                  <option value="SaaS">SaaS</option>
                  <option value="Consumer">Consumer</option>
                  <option value="EdTech">EdTech</option>
                  <option value="HealthTech">HealthTech</option>
                </select>
              </div>
              <span className="font-mono font-bold text-neutral-700">
                {rankedPeople.length} matching companies · as of {dbGeneratedAt ? dbGeneratedAt.slice(0, 10) : "today"}
              </span>
            </div>
          </div>

          {loadingDb ? (
            <div className="nb-card p-6 text-sm font-bold">Loading matches...</div>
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
          ) : matchTab === "jobs" ? (
            /* 3-column Job + Founder Match Cards */
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {rankedPeople.map((item) => {
                const role = item.matchedRole!;
                const contactLabel = item.founder.roleType === "founder" ? "Founder" : "HR";
                const displayEmail =
                  state.localHrUnmask?.[item.startup.domain]?.email ||
                  item.founder.email.address;
                return (
                  <div
                    key={item.founder.id}
                    className="nb-card flex flex-col justify-between p-4 bg-white"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-neutral-600">
                          {item.startup.name}
                        </span>
                        <span className="nb-badge bg-[#4ade80] shrink-0">
                          {item.score}% match
                        </span>
                      </div>

                      <h3 className="text-base font-black leading-snug">
                        {role.title}
                      </h3>

                      <div className="text-xs text-neutral-600">
                        {role.location || item.startup.city} · {item.startup.sector} · {role.source}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <span className="nb-badge bg-[#4ade80]">Your skills fit</span>
                        {item.reasons.slice(0, 2).map((r, i) => (
                          <span key={i} className="nb-badge bg-[#fde047]">
                            {r.label}
                          </span>
                        ))}
                      </div>

                      <div className="border-t border-black/15 pt-2 text-[11px] font-mono text-neutral-700 truncate">
                        <strong>{contactLabel}:</strong> {item.founder.name} · {displayEmail}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 pt-2 border-t border-black/15">
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => handleOpenDraftFor(item, role)}
                          className="nb-btn bg-[#fde047] px-2.5 py-1 text-xs"
                        >
                          Draft Email
                        </button>
                        <a
                          href={role.url}
                          target="_blank"
                          rel="noreferrer"
                          className="nb-btn bg-white px-2.5 py-1 text-xs"
                        >
                          Apply ↗
                        </a>
                      </div>
                      <button
                        onClick={() => {
                          setSelectedRole(role);
                          setState((p) => ({
                            ...p,
                            selectedFounderId: item.founder.id,
                            step: 4,
                          }));
                        }}
                        className="text-xs font-bold underline"
                      >
                        Details →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* 3-column HR Contacts Match Cards */
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {rankedPeople
                .filter((item) => item.founder.roleType === "hr")
                .map((item) => {
                  const displayEmail =
                    state.localHrUnmask?.[item.startup.domain]?.email ||
                    item.founder.email.address;
                  return (
                    <div
                      key={item.founder.id}
                      className="nb-card flex flex-col justify-between p-4 bg-white"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-600">
                            {item.startup.name} · {item.startup.city}
                          </span>
                          <span className="nb-badge bg-[#4ade80] shrink-0">
                            {item.score}% match
                          </span>
                        </div>

                        <h3 className="text-base font-black leading-snug">
                          {item.founder.name}
                        </h3>
                        <p className="text-xs text-neutral-700 line-clamp-2">
                          {item.founder.role}
                        </p>

                        <div className="font-mono text-xs font-bold bg-neutral-100 border border-black px-2 py-1 truncate">
                          {displayEmail}
                        </div>

                        <div className="text-xs text-neutral-600">
                          {item.matchingRoles.length} matching role{item.matchingRoles.length === 1 ? "" : "s"} · Top: <strong>{item.matchedRole?.title}</strong>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 pt-2 border-t border-black/15">
                        <button
                          onClick={() => handleOpenDraftFor(item, item.matchedRole)}
                          className="nb-btn bg-[#fde047] px-3 py-1 text-xs"
                        >
                          Draft Email
                        </button>
                        <button
                          onClick={() => {
                            setSelectedRole(item.matchedRole);
                            setState((p) => ({
                              ...p,
                              selectedFounderId: item.founder.id,
                              step: 4,
                            }));
                          }}
                          className="text-xs font-bold underline"
                        >
                          All Roles →
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* STEP 4: CONTACT AND ROLE (Clean, zero-clutter details view) */}
      {state.step === 4 && selectedEntry && (
        <section className="nb-card p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase text-neutral-600">
                {selectedEntry.startup.name} · {selectedEntry.startup.sector} · {selectedEntry.startup.city}
              </div>
              <h1 className="text-2xl font-black mt-0.5">{selectedEntry.founder.name}</h1>
              <p className="text-sm font-semibold text-neutral-700">
                {selectedEntry.founder.role}
              </p>
            </div>
            <span className="nb-badge bg-[#4ade80]">
              {selectedEntry.score}% match
            </span>
          </div>

          {/* Clean Contact Email Box (no technical DNS/SMTP clutter) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-black bg-neutral-50 p-3 text-xs">
            <div>
              <div className="text-[11px] font-bold uppercase text-neutral-600">
                Contact Email (Draft only — nothing is sent)
              </div>
              <div className="font-mono text-sm font-black mt-0.5">
                {state.localHrUnmask?.[selectedEntry.startup.domain]?.email ||
                  selectedEntry.founder.email.address}
              </div>
            </div>
            <label className="nb-btn bg-white px-2.5 py-1.5 text-[11px] cursor-pointer">
              Import HR CSV to unmask locally
              <input
                type="file"
                accept=".csv"
                className="hidden"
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
            </label>
          </div>

          {/* Matching Open Roles */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase">
                Matching Open Roles ({selectedEntry.matchingRoles.length})
              </h2>
              <span className="text-[11px] font-mono text-neutral-500">
                Data as of {dbGeneratedAt ? dbGeneratedAt.slice(0, 10) : "latest run"}
              </span>
            </div>

            <div className="space-y-2">
              {selectedEntry.matchingRoles.map((role) => {
                const isSel =
                  selectedRole?.externalId === role.externalId &&
                  selectedRole?.source === role.source;
                return (
                  <div
                    key={`${role.source}:${role.externalId}`}
                    onClick={() => setSelectedRole(role)}
                    className={`flex flex-wrap cursor-pointer items-center justify-between gap-2 border-2 border-black px-3 py-2.5 text-xs ${
                      isSel ? "bg-[#fde047]" : "bg-white hover:bg-[#fef9c3]"
                    }`}
                  >
                    <div>
                      <div className="font-black text-sm">{role.title}</div>
                      <div className="text-neutral-600">
                        {role.team} · {role.location}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={role.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="nb-btn bg-white px-2.5 py-1 text-xs"
                      >
                        Apply ↗
                      </a>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDraft(role);
                        }}
                        className="nb-btn bg-[#4ade80] px-2.5 py-1 text-xs"
                      >
                        Draft Email →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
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
