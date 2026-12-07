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
  Upload,
} from "lucide-react";
import { KoalaCompanion } from "./koala-companion";
import {
  buildSubjectVariants,
  composeBumpEmail,
  composeTemplateInBrowser,
  extractFactsInBrowser,
  parseCvProfileFields,
  scoreAllOpenRolesInBrowser,
  scoreHrCompanyMatch,
  scoreMatchInBrowser,
  validateDraftInBrowser,
} from "@/core/engine";
import {
  buildEmlContent,
  buildGmailComposeUrl,
  buildSelfMailtoLink,
  DEFAULT_STATE,
  idbClearState,
  idbLoadState,
  idbSaveState,
} from "@/core/storage";
import {
  Fact,
  FactKind,
  HrCompany,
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
  const [hrCompanies, setHrCompanies] = useState<HrCompany[]>([]);
  const [skillWeights, setSkillWeights] = useState<Record<string, number>>({});
  const [dbGeneratedAt, setDbGeneratedAt] = useState<string>("");
  const [loadingDb, setLoadingDb] = useState(true);
  const [matchTab, setMatchTab] = useState<"jobs" | "hr">("jobs");
  const [sectorFilter, setSectorFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [maxDaysAgo, setMaxDaysAgo] = useState<number>(0); // 0 = all live
  const [searchQ, setSearchQ] = useState("");
  const [selectedRole, setSelectedRole] = useState<OpenRole | null>(null);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [newFactKind, setNewFactKind] = useState<FactKind>("skill");
  const [newFactValue, setNewFactValue] = useState("");
  const [copiedMsg, setCopiedMsg] = useState("");
  const [parsingCv, setParsingCv] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [showRawCv, setShowRawCv] = useState(false);
  const [expTier, setExpTier] = useState("0-1 yr");
  const [proofLink, setProofLink] = useState("");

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
      setUploadedFileName(file.name);
      const ghMatch = text.match(/https?:\/\/(?:github\.com|linkedin\.com\/in)\/[^\s)]+/i);
      if (ghMatch && !proofLink) setProofLink(ghMatch[0]);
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
    idbLoadState().then((loaded) => {
      setState(loaded);
      setHydrated(true);
    });
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    fetch(`${basePath}/data/koala-db.json`)
      .then((r) => r.json())
      .then((d) => {
        setStartups(d.startups || []);
        setHrCompanies(d.hrCompanies || []);
        setSkillWeights(d.skillWeights || {});
        setDbGeneratedAt(d.generatedAt || "");
      })
      .finally(() => setLoadingDb(false));
  }, []);

  useEffect(() => {
    if (hydrated) idbSaveState(state);
  }, [state, hydrated]);

  const rankedRoles = useMemo(() => {
    return scoreAllOpenRolesInBrowser(
      state.profile,
      state.facts,
      startups,
      skillWeights
    ).filter((item) => {
      if (sectorFilter && item.startup.sector !== sectorFilter) return false;
      if (cityFilter && item.startup.city !== cityFilter) return false;
      if (maxDaysAgo > 0 && item.role.postedAt) {
        const ageDays =
          (Date.now() - new Date(item.role.postedAt).getTime()) /
          (1000 * 60 * 60 * 24);
        if (ageDays > maxDaysAgo) return false;
      }
      if (searchQ) {
        const hay = `${item.role.title} ${item.startup.name} ${item.founder.name} ${item.startup.sector} ${item.startup.city}`.toLowerCase();
        if (!hay.includes(searchQ.toLowerCase())) return false;
      }
      const roleKey = `${item.startup.id}-${item.role.source}-${item.role.externalId}`;
      if (state.hiddenIds?.includes(roleKey)) return false;
      return true;
    });
  }, [startups, state.profile, state.facts, state.hiddenIds, skillWeights, sectorFilter, cityFilter, maxDaysAgo, searchQ]);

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
        if (maxDaysAgo > 0 && item.matchedRole?.postedAt) {
          const ageDays =
            (Date.now() - new Date(item.matchedRole.postedAt).getTime()) /
            (1000 * 60 * 60 * 24);
          if (ageDays > maxDaysAgo) return false;
        }
        if (searchQ) {
          const roleTitles = (item.matchingRoles || []).map((r) => r.title).join(" ");
          const hay = `${item.startup.name} ${item.founder.name} ${item.startup.sector} ${item.startup.city} ${roleTitles}`.toLowerCase();
          if (!hay.includes(searchQ.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => b.score - a.score);
  }, [startups, state.profile, state.facts, sectorFilter, cityFilter, maxDaysAgo, searchQ]);

  const matchedHrCompanies = useMemo(() => {
    return hrCompanies
      .map((c) => scoreHrCompanyMatch(state.profile, state.facts, c))
      .filter((item) => {
        if (!item.passedFit) return false;
        if (sectorFilter && item.company.sector !== sectorFilter) return false;
        if (cityFilter && item.company.city !== cityFilter) return false;
        if (searchQ) {
          const hay = `${item.company.name} ${item.company.sector} ${item.company.city} ${item.company.contacts.map((x) => x.name).join(" ")}`.toLowerCase();
          if (!hay.includes(searchQ.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => b.score - a.score);
  }, [hrCompanies, state.profile, state.facts, sectorFilter, cityFilter, searchQ]);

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

  const handleOpenDraftForHr = (
    company: HrCompany,
    contact: HrCompany["contacts"][number]
  ) => {
    const fakeStartup: StaticStartup = {
      id: company.id,
      name: company.name,
      domain: company.domain,
      website: company.website,
      description: company.description,
      sector: company.sector,
      stage: company.foundedYear ? `Founded ${company.foundedYear}` : "Growth",
      fundingPublic: "",
      city: company.city,
      techStack: [],
      openRoles: [],
      provenance: "HR Contact Sheet",
      sourceUrl: company.website,
      retrievedAt: dbGeneratedAt,
      supportingSnippet: company.description,
      founders: [],
    };
    const fakeFounder = {
      id: contact.id,
      name: contact.name,
      role: contact.title,
      roleType: "hr",
      bio: `${contact.title} at ${company.name}`,
      provenance: "HR Contact Sheet",
      sourceUrl: company.website,
      retrievedAt: dbGeneratedAt,
      supportingSnippet: contact.email,
      facts: [],
      email: {
        address: contact.email,
        status: "published" as const,
        confidence: 95,
        method: "hr_sheet",
      },
    };
    const composed = composeTemplateInBrowser(
      state.profile,
      state.facts,
      fakeStartup,
      fakeFounder,
      null
    );
    setState((prev) => ({
      ...prev,
      selectedFounderId: contact.id,
      step: 5,
      drafts: {
        ...prev.drafts,
        [contact.id]: {
          founderId: contact.id,
          ...composed,
          updatedAt: new Date().toISOString(),
        },
      },
      tracker: {
        ...prev.tracker,
        [contact.id]: prev.tracker[contact.id] || "Not yet",
      },
    }));
  };

  const handleOpenDraft = (explicitRole?: OpenRole | null) => {
    if (!selectedEntry) return;
    handleOpenDraftFor(selectedEntry, explicitRole);
  };

  const handleDraftChange = (subject: string, body: string) => {
    const fid = state.selectedFounderId;
    if (!fid) return;
    const validation = validateDraftInBrowser(
      body,
      state.facts,
      selectedEntry?.startup.name || "",
      selectedEntry?.founder.name || "",
      selectedEntry?.startup.openRoles || []
    );
    setState((prev) => ({
      ...prev,
      drafts: {
        ...prev.drafts,
        [fid]: {
          founderId: fid,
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
    idbClearState();
    setState(DEFAULT_STATE);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <KoalaCompanion />
      {/* Header: Clickable 6-Step Progress Bar */}
      <header className="mb-6 space-y-3 border-b-2 border-black pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="nb-card bg-[#fde047] text-[#111111] px-3 py-1 text-xl font-black">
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
            {(state.step > 1 || state.facts.length > 0 || Object.keys(state.drafts).length > 0) && (
              <>
                <button
                  onClick={handleExportJson}
                  className="nb-btn bg-white px-3 py-1.5 text-xs"
                >
                  Export JSON
                </button>
                <button
                  onClick={handleClearData}
                  className="nb-btn bg-[#fb923c] text-[#111111] px-3 py-1.5 text-xs"
                >
                  Clear all my data
                </button>
              </>
            )}
          </div>
        </div>
        <nav className="flex flex-wrap gap-1.5">
          {STEP_TITLES.map((title, idx) => {
            const num = idx + 1;
            const active = state.step === num;
            return (
              <button
                key={title}
                onClick={() => setStep(num)}
                className={`nb-btn px-2.5 py-1 text-xs ${
                  active ? "bg-[#fde047] text-[#111111]" : "bg-white"
                }`}
              >
                {num}. {title}
              </button>
            );
          })}
        </nav>
      </header>

      {/* STEP 1: BACKGROUND */}
      {state.step === 1 && (
        <section className="nb-card p-6 space-y-5">
          <h1 className="text-xl font-black">Add your background</h1>

          {/* Neo-Brutalist Dropzone */}
          <label
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-black p-5 text-center transition-colors ${
              uploadedFileName ? "bg-[#4ade80]" : "bg-[#FFFDF5] hover:bg-[#fef9c3]"
            }`}
          >
            <Upload className="h-6 w-6 text-[#111111]" />
            {parsingCv ? (
              <span className="text-xs font-black">Parsing CV in browser...</span>
            ) : uploadedFileName ? (
              <span className="text-xs font-black">
                ✓ Parsed {uploadedFileName} — form auto-filled
              </span>
            ) : (
              <span className="text-xs font-bold">
                Drop your CV here (PDF, DOCX, TXT) or click to browse
              </span>
            )}
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={(e) => handleCvUpload(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <div className="grid gap-4 md:grid-cols-2 text-sm">
            <div>
              <label className="mb-1 block font-bold">Full Name</label>
              <input
                className="nb-input w-full"
                placeholder="e.g. Aviroop Das"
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
                Your Email (for previews &amp; sending)
              </label>
              <input
                className="nb-input w-full"
                placeholder="you@gmail.com"
                value={state.profile.email}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, email: e.target.value },
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <label className="block font-bold">Target Role</label>
              <input
                className="nb-input w-full"
                placeholder="e.g. Founding Full-Stack Engineer"
                value={state.profile.targetRole}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, targetRole: e.target.value },
                  }))
                }
              />
              <div className="flex flex-wrap gap-1.5">
                {["Full-Stack", "Backend", "AI / ML", "Frontend", "Product"].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        profile: { ...p.profile, targetRole: `${r} Engineer` },
                      }))
                    }
                    className={`border border-black px-2 py-0.5 text-[11px] font-bold ${
                      state.profile.targetRole.toLowerCase().includes(r.toLowerCase())
                        ? "bg-[#fde047]"
                        : "bg-white hover:bg-neutral-100"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <div className="flex gap-1 pt-1">
                {["0-1 yr", "1-3 yrs", "3-5 yrs", "5+ yrs"].map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setExpTier(tier)}
                    className={`flex-1 border border-black py-1 text-[11px] font-bold ${
                      expTier === tier ? "bg-black text-white" : "bg-white"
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
                {["Remote", "Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Kolkata"].map(
                  (city) => {
                    const active = state.profile.location
                      .toLowerCase()
                      .includes(city.toLowerCase());
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() =>
                          setState((p) => ({
                            ...p,
                            profile: { ...p.profile, location: city },
                          }))
                        }
                        className={`border border-black px-2.5 py-1 text-xs font-bold ${
                          active ? "bg-[#fde047]" : "bg-white hover:bg-neutral-100"
                        }`}
                      >
                        {active ? `✓ ${city}` : city}
                      </button>
                    );
                  }
                )}
              </div>
              <input
                className="nb-input w-full text-xs"
                placeholder="Or type another city..."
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

          <div className="grid gap-4 md:grid-cols-2 text-sm">
            <div>
              <label className="mb-1 block font-bold">
                Skills &amp; Interests (comma-separated)
              </label>
              <input
                className="nb-input w-full"
                placeholder="e.g. Python, TypeScript, RAG, Fintech"
                value={state.profile.interests}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, interests: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">
                Proof Link (GitHub / Portfolio / LinkedIn)
              </label>
              <input
                className="nb-input w-full"
                placeholder="https://github.com/yourhandle"
                value={proofLink}
                onChange={(e) => setProofLink(e.target.value)}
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
                value={state.profile.rawCvText}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    profile: { ...p.profile, rawCvText: e.target.value },
                  }))
                }
              />
            )}
          </div>

          <button
            onClick={handleExtractFacts}
            disabled={!state.profile.rawCvText.trim() && !state.profile.targetRole.trim()}
            title="Upload a CV or enter a target role to continue"
            className="nb-btn w-full bg-[#fde047] py-3 text-sm disabled:opacity-50"
          >
            Extract Facts &amp; See {rankedRoles.length || "Matching"} Roles →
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
                <select
                  className="nb-input py-1 text-xs font-bold"
                  value={maxDaysAgo}
                  onChange={(e) => setMaxDaysAgo(Number(e.target.value))}
                >
                  <option value={0}>All live</option>
                  <option value={7}>Last 7 days</option>
                  <option value={14}>Last 14 days</option>
                  <option value={30}>Last 30 days</option>
                </select>
              </div>
              <span className="font-mono font-bold text-[#111111]">
                {matchTab === "jobs"
                  ? `${rankedRoles.length} matching open roles`
                  : `${matchedHrCompanies.length} matching companies`}{" "}
                · as of {dbGeneratedAt ? dbGeneratedAt.slice(0, 10) : "today"}
              </span>
            </div>
          </div>

          {loadingDb ? (
            <div className="nb-card p-6 text-sm font-bold text-[#111111]">Loading matches...</div>
          ) : matchTab === "jobs" ? (
            rankedRoles.length === 0 ? (
              <div className="nb-card p-8 text-center space-y-3 text-[#111111]">
                <div className="text-lg font-black">No matching openings right now</div>
                <p className="text-xs text-neutral-700">
                  Only companies with open roles that fit your CV skills or target role are shown.
                </p>
                <button
                  onClick={() => setStep(2)}
                  className="nb-btn bg-[#fde047] px-4 py-2 text-xs text-[#111111]"
                >
                  ← Edit skills or target role
                </button>
              </div>
            ) : (
              /* 3-column Ranked Open Roles + Founder Email Cards */
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {rankedRoles.slice(0, 60).map((item) => {
                  const role = item.role;
                  return (
                    <div
                      key={`${item.startup.id}-${role.source}-${role.externalId}`}
                      className="nb-card flex flex-col justify-between p-4 bg-white text-[#111111]"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-700">
                            {item.startup.name}
                          </span>
                          <span className="nb-badge bg-[#4ade80] text-[#111111] shrink-0">
                            {item.score}% match
                          </span>
                        </div>

                        <h3 className="text-base font-black leading-snug text-[#111111]">
                          {role.title}
                        </h3>

                        <div className="text-xs text-neutral-700">
                          {role.location || item.startup.city} · {item.startup.sector} · {role.source}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <span className="nb-badge bg-[#4ade80] text-[#111111]">Your skills fit</span>
                          {item.reasons.slice(0, 2).map((r, i) => (
                            <span key={i} className="nb-badge bg-[#fde047] text-[#111111]">
                              {r.label}
                            </span>
                          ))}
                        </div>

                        <div className="border-t border-black/20 pt-2 text-[11px] font-mono text-[#111111] space-y-0.5">
                          <div className="font-bold truncate">
                            Founder: {item.founder.name} ({item.founder.role})
                          </div>
                          <div className="truncate text-neutral-800">
                            {item.founder.email.address}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 pt-2 border-t border-black/15">
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => {
                              const composed = composeTemplateInBrowser(
                                state.profile,
                                state.facts,
                                item.startup,
                                item.founder,
                                role
                              );
                              setState((prev) => ({
                                ...prev,
                                selectedFounderId: item.founder.id,
                                step: 5,
                                drafts: {
                                  ...prev.drafts,
                                  [item.founder.id]: {
                                    founderId: item.founder.id,
                                    ...composed,
                                    updatedAt: new Date().toISOString(),
                                  },
                                },
                                tracker: {
                                  ...prev.tracker,
                                  [item.founder.id]: prev.tracker[item.founder.id] || "Not yet",
                                },
                              }));
                            }}
                            className="nb-btn bg-[#fde047] text-[#111111] px-2.5 py-1 text-xs"
                          >
                            Draft Email
                          </button>
                          <a
                            href={role.url}
                            target="_blank"
                            rel="noreferrer"
                            className="nb-btn bg-white text-[#111111] px-2.5 py-1 text-xs"
                          >
                            Apply ↗
                          </a>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              const roleKey = `${item.startup.id}-${role.source}-${role.externalId}`;
                              setState((p) => ({
                                ...p,
                                hiddenIds: [...(p.hiddenIds || []), roleKey],
                              }));
                            }}
                            className="text-[11px] text-neutral-500 hover:underline"
                          >
                            Hide
                          </button>
                          <button
                            onClick={() => {
                              setSelectedRole(role);
                              setState((p) => ({
                                ...p,
                                selectedFounderId: item.founder.id,
                                step: 4,
                              }));
                            }}
                            className="text-xs font-bold underline text-[#111111]"
                          >
                            Details →
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : matchedHrCompanies.length === 0 ? (
            <div className="nb-card p-8 text-center space-y-3 text-[#111111]">
              <div className="text-lg font-black">No matching companies right now</div>
              <p className="text-xs text-neutral-700">
                Add interests (e.g. Fintech, AI/ML, SaaS) or city in your profile to match HR contacts.
              </p>
              <button
                onClick={() => setStep(2)}
                className="nb-btn bg-[#fde047] px-4 py-2 text-xs text-[#111111]"
              >
                ← Edit profile facts
              </button>
            </div>
          ) : (
            /* 3-column Company-Matched HR Lists (all 330 HR companies matched against CV) */
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {matchedHrCompanies.slice(0, 60).map(({ company, score, reasons }) => (
                <div
                  key={company.id}
                  className="nb-card flex flex-col justify-between p-4 bg-white text-[#111111]"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-neutral-700">
                        {company.sector} · {company.city}
                      </span>
                      <span className="nb-badge bg-[#4ade80] text-[#111111] shrink-0">
                        {score}% match
                      </span>
                    </div>

                    <h3 className="text-base font-black leading-snug text-[#111111]">
                      {company.name}
                    </h3>
                    <p className="text-xs text-neutral-700 line-clamp-2">
                      {company.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {reasons.map((r, i) => (
                        <span key={i} className="nb-badge bg-[#fde047] text-[#111111]">
                          {r.label}
                        </span>
                      ))}
                    </div>

                    <div className="border-t border-black/20 pt-2 space-y-1.5">
                      <div className="text-[11px] font-black uppercase text-neutral-700">
                        HR Contacts ({company.contacts.length})
                      </div>
                      {company.contacts.slice(0, 3).map((hr) => (
                        <div
                          key={hr.id}
                          className="flex items-center justify-between gap-2 border border-black bg-neutral-50 px-2 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#111111] truncate">{hr.name}</div>
                            <div className="text-neutral-600 truncate">{hr.title}</div>
                            <div className="font-mono font-bold text-[#111111] truncate">
                              {hr.email}
                            </div>
                          </div>
                          <button
                            onClick={() => handleOpenDraftForHr(company, hr)}
                            className="nb-btn bg-[#fde047] text-[#111111] px-2 py-1 text-[10px] shrink-0"
                          >
                            Draft
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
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

          {/* Clean Founder Email Box (unmasked, OpenLeads pattern-resolved) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-black bg-neutral-50 p-3 text-xs text-[#111111]">
            <div>
              <div className="text-[11px] font-bold uppercase text-neutral-600">
                Founder Email (sourced via OpenLeads · Draft only)
              </div>
              <div className="font-mono text-sm font-black mt-0.5 text-[#111111]">
                {selectedEntry.founder.email.address}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                  `${selectedEntry.founder.name} ${selectedEntry.startup.name}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="nb-btn bg-white px-2.5 py-1 text-[11px] text-[#111111]"
              >
                LinkedIn Search ↗
              </a>
              <span className="nb-badge bg-[#fde047] text-[#111111]">
                {selectedEntry.founder.email.confidence}% · {selectedEntry.founder.email.status}
              </span>
            </div>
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
      {state.step === 5 && activeDraft && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="nb-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">Review & Edit Email</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobilePreview((m) => !m)}
                  className="nb-btn bg-white px-2.5 py-0.5 text-[11px]"
                >
                  {mobilePreview ? "Editor View" : "Mobile Preview (360px)"}
                </button>
                <span
                  className={`nb-badge ${
                    activeDraft.wordCount <= 150 ? "bg-[#4ade80] text-[#111111]" : "bg-[#fb923c] text-[#111111]"
                  }`}
                >
                  {activeDraft.wordCount} words
                </span>
              </div>
            </div>

            {mobilePreview && (
              <div className="mx-auto w-[360px] max-w-full border-2 border-black bg-white p-4 text-xs text-[#111111] space-y-2">
                <div className="font-bold border-b border-black/20 pb-1">
                  {activeDraft.subject}
                </div>
                <div className="whitespace-pre-wrap leading-relaxed">
                  {activeDraft.body}
                </div>
              </div>
            )}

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
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold uppercase">Subject</label>
                <button
                  type="button"
                  onClick={() => {
                    const proj = state.facts.find((f) => f.kind === "project")?.value;
                    const { subjectA, subjectB } = buildSubjectVariants(
                      selectedEntry?.matchedRole?.title || state.profile.targetRole,
                      selectedEntry?.startup.name || "",
                      proj
                    );
                    handleDraftChange(
                      activeDraft.subject === subjectA ? subjectB : subjectA,
                      activeDraft.body
                    );
                  }}
                  className="text-[11px] font-bold underline"
                >
                  Swap Subject A/B
                </button>
              </div>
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
                href={buildGmailComposeUrl(
                  selectedEntry?.founder.email.address || "",
                  activeDraft.subject,
                  activeDraft.body
                )}
                target="_blank"
                rel="noreferrer"
                className="nb-btn flex items-center gap-1.5 bg-[#4ade80] px-3 py-2 text-xs text-[#111111]"
              >
                <Mail className="h-3.5 w-3.5" /> Open in Gmail
              </a>
              <a
                href={buildSelfMailtoLink(
                  state.profile.email,
                  activeDraft.subject,
                  activeDraft.body
                )}
                className="nb-btn flex items-center gap-1.5 bg-[#fde047] px-3 py-2 text-xs text-[#111111]"
              >
                Test to Myself
              </a>
              <button
                type="button"
                onClick={() => {
                  const bump = composeBumpEmail(
                    selectedEntry?.founder.name || "there",
                    selectedEntry?.startup.name || "your team",
                    selectedEntry?.matchedRole?.title || state.profile.targetRole,
                    state.profile.name
                  );
                  handleDraftChange(bump.subject, bump.body);
                }}
                className="nb-btn bg-white px-3 py-2 text-xs text-[#111111]"
              >
                Day-4 Bump
              </button>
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
                  a.download = `koala-draft-${selectedEntry?.startup.domain || "contact"}.eml`;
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
            {selectedEntry?.matchedRole && (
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-black">Outreach Tracker</h2>
            <button
              onClick={() => {
                const rows = ["Contact,Company,Status"];
                for (const fid of Object.keys(state.drafts)) {
                  const person = rankedPeople.find((p) => p.founder.id === fid);
                  rows.push(
                    `"${person?.founder.name || fid}","${person?.startup.name || ""}","${state.tracker[fid] || "Not yet"}"`
                  );
                }
                const blob = new Blob([rows.join("\n")], { type: "text/csv" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "koala-tracker.csv";
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="nb-btn bg-white px-3 py-1.5 text-xs"
            >
              Export CSV
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="border-2 border-black bg-neutral-50 p-2">
              <div className="font-bold text-neutral-600">Drafted</div>
              <div className="text-lg font-black">{Object.keys(state.drafts).length}</div>
            </div>
            <div className="border-2 border-black bg-[#fde047] p-2">
              <div className="font-bold">Replied</div>
              <div className="text-lg font-black">
                {Object.values(state.tracker).filter((v) => v === "Yes, replied").length}
              </div>
            </div>
            <div className="border-2 border-black bg-[#4ade80] p-2">
              <div className="font-bold">Meetings</div>
              <div className="text-lg font-black">
                {Object.values(state.tracker).filter((v) => v === "Meeting booked").length}
              </div>
            </div>
            <div className="border-2 border-black bg-white p-2">
              <div className="font-bold text-neutral-600">No reply</div>
              <div className="text-lg font-black">
                {Object.values(state.tracker).filter((v) => v === "No reply").length}
              </div>
            </div>
          </div>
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
