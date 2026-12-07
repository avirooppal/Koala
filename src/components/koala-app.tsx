"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { KoalaCompanion } from "./koala-companion";
import { BackgroundWorkspace } from "./BackgroundWorkspace";
import { DiscoverWorkspace } from "./DiscoverWorkspace";
import { EmailStudio } from "./EmailStudio";
import { OutreachTracker } from "./OutreachTracker";
import {
  composeBumpEmail,
  composeTemplateInBrowser,
  extractFactsInBrowser,
  parseCvProfileFields,
  RankedRoleMatch,
  scoreAllOpenRolesInBrowser,
  scoreHrCompanyMatch,
  validateDraftInBrowser,
} from "@/core/engine";
import {
  DEFAULT_STATE,
  idbClearState,
  idbLoadState,
  idbSaveState,
} from "@/core/storage";
import {
  DraftRecord,
  Fact,
  HrCompany,
  KoalaLocalState,
  OpenRole,
  OutreachRecord,
  PitchAngle,
  ResponseStatus,
  StaticStartup,
  UserProfile,
} from "@/core/types";

const STEP_TITLES = [
  "Background",
  "Discover",
  "Email Studio",
  "Track",
] as const;

export function KoalaApp() {
  const [state, setState] = useState<KoalaLocalState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [startups, setStartups] = useState<StaticStartup[]>([]);
  const [hrCompanies, setHrCompanies] = useState<HrCompany[]>([]);
  const [skillWeights, setSkillWeights] = useState<Record<string, number>>({});
  const [dbGeneratedAt, setDbGeneratedAt] = useState("");
  const [loadingDb, setLoadingDb] = useState(true);
  const [parsingCv, setParsingCv] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState("");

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

  const hrCompaniesByDomain = useMemo(() => {
    const map = new Map<string, HrCompany>();
    for (const c of hrCompanies) {
      if (c.domain) map.set(c.domain.toLowerCase(), c);
    }
    return map;
  }, [hrCompanies]);

  const rankedRoles = useMemo(() => {
    const hidden = new Set(state.hiddenIds || []);
    return scoreAllOpenRolesInBrowser(
      state.profile,
      state.facts,
      startups,
      skillWeights
    ).filter((item) => {
      const roleKey = `${item.startup.id}-${item.role.source}-${item.role.externalId}`;
      return !hidden.has(roleKey);
    });
  }, [startups, state.profile, state.facts, state.hiddenIds, skillWeights]);

  const matchedHrCompanies = useMemo(() => {
    return hrCompanies
      .map((c) => scoreHrCompanyMatch(state.profile, state.facts, c))
      .filter((item) => item.passedFit)
      .sort((a, b) => b.score - a.score);
  }, [hrCompanies, state.profile, state.facts]);

  const setStep = (step: number) =>
    setState((prev) => ({ ...prev, step: Math.max(1, Math.min(4, step)) }));

  const handleProfileChange = (patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  };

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
        text = Array.isArray(res.text)
          ? res.text.join("\n")
          : String(res.text || "");
      } else if (lower.endsWith(".docx")) {
        const mammoth = await import("mammoth");
        const res = await mammoth.extractRawText({ arrayBuffer: buf });
        text = res.value || "";
      } else {
        text = new TextDecoder().decode(buf);
      }

      const parsed = parseCvProfileFields(text);
      const ghMatch = text.match(
        /https?:\/\/(?:github\.com|linkedin\.com\/in)\/[^\s)]+/i
      );
      setUploadedFileName(file.name);

      setState((prev) => {
        const nextProfile: UserProfile = {
          ...prev.profile,
          name: parsed.name || prev.profile.name,
          email: parsed.email || prev.profile.email,
          location: parsed.location || prev.profile.location,
          targetRole: parsed.targetRole || prev.profile.targetRole,
          interests: parsed.interests || prev.profile.interests,
          offer: parsed.offer || prev.profile.offer,
          proofLink: prev.profile.proofLink || (ghMatch ? ghMatch[0] : ""),
          rawCvText: text,
        };
        const extracted = extractFactsInBrowser(nextProfile);
        return {
          ...prev,
          profile: nextProfile,
          facts: extracted,
        };
      });
    } finally {
      setParsingCv(false);
    }
  };

  const handleExtractFacts = () => {
    setState((prev) => ({
      ...prev,
      facts: extractFactsInBrowser(prev.profile),
    }));
  };

  const handleFactsChange = (facts: Fact[]) => {
    setState((prev) => ({ ...prev, facts }));
  };

  const handleToggleShortlist = (roleKey: string) => {
    setState((prev) => {
      const exists = prev.shortlistIds.includes(roleKey);
      return {
        ...prev,
        shortlistIds: exists
          ? prev.shortlistIds.filter((id) => id !== roleKey)
          : [...prev.shortlistIds, roleKey],
      };
    });
  };

  const handleHideRole = (roleKey: string) => {
    setState((prev) => ({
      ...prev,
      hiddenIds: [...(prev.hiddenIds || []), roleKey],
      shortlistIds: prev.shortlistIds.filter((id) => id !== roleKey),
    }));
  };

  const buildFounderDraftAndRecord = (
    match: RankedRoleMatch,
    explicitRole?: OpenRole,
    angle: PitchAngle = "role_sniper",
    existingRecord?: OutreachRecord
  ): { contactId: string; draft: DraftRecord; record: OutreachRecord } => {
    const role = explicitRole || match.role;
    const contactId = match.founder.id;
    const composed = composeTemplateInBrowser(
      state.profile,
      state.facts,
      match.startup,
      match.founder,
      role,
      angle
    );
    const now = new Date().toISOString();
    const draft: DraftRecord = {
      founderId: contactId,
      contactName: match.founder.name,
      contactRole: match.founder.role,
      companyName: match.startup.name,
      domain: match.startup.domain,
      email: match.founder.email.address,
      roleTitle: role.title,
      roleUrl: role.url,
      ...composed,
      updatedAt: now,
    };
    const record: OutreachRecord = existingRecord
      ? {
          ...existingRecord,
          roleTitle: role.title,
          roleUrl: role.url,
          events: [
            ...existingRecord.events,
            { type: "Draft refreshed", at: now, note: angle },
          ],
        }
      : {
          contactId,
          contactName: match.founder.name,
          contactRole: match.founder.role,
          companyName: match.startup.name,
          domain: match.startup.domain,
          email: match.founder.email.address,
          roleTitle: role.title,
          roleUrl: role.url,
          status: "Not yet",
          notes: "",
          draftedAt: now,
          events: [{ type: "Drafted", at: now, note: role.title }],
        };
    return { contactId, draft, record };
  };

  const handleDraftForFounder = (
    match: RankedRoleMatch,
    explicitRole?: OpenRole
  ) => {
    setState((prev) => {
      const { contactId, draft, record } = buildFounderDraftAndRecord(
        match,
        explicitRole,
        "role_sniper",
        prev.outreach[match.founder.id]
      );
      return {
        ...prev,
        selectedFounderId: contactId,
        step: 3,
        drafts: { ...prev.drafts, [contactId]: draft },
        tracker: {
          ...prev.tracker,
          [contactId]: prev.tracker[contactId] || "Not yet",
        },
        outreach: { ...prev.outreach, [contactId]: record },
      };
    });
  };

  const handleDraftBatchShortlist = (matches: RankedRoleMatch[]) => {
    if (matches.length === 0) return;
    setState((prev) => {
      const nextDrafts = { ...prev.drafts };
      const nextTracker = { ...prev.tracker };
      const nextOutreach = { ...prev.outreach };
      let firstId = prev.selectedFounderId;

      for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        const { contactId, draft, record } = buildFounderDraftAndRecord(
          m,
          m.role,
          "role_sniper",
          nextOutreach[m.founder.id]
        );
        if (i === 0) firstId = contactId;
        nextDrafts[contactId] = draft;
        nextTracker[contactId] = nextTracker[contactId] || "Not yet";
        nextOutreach[contactId] = record;
      }

      return {
        ...prev,
        selectedFounderId: firstId,
        step: 3,
        shortlistIds: [],
        drafts: nextDrafts,
        tracker: nextTracker,
        outreach: nextOutreach,
      };
    });
  };

  const handleDraftForHr = (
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
      null,
      "role_sniper"
    );
    const now = new Date().toISOString();

    setState((prev) => {
      const existing = prev.outreach[contact.id];
      const record: OutreachRecord = existing
        ? {
            ...existing,
            events: [...existing.events, { type: "Draft refreshed", at: now }],
          }
        : {
            contactId: contact.id,
            contactName: contact.name,
            contactRole: contact.title,
            companyName: company.name,
            domain: company.domain,
            email: contact.email,
            roleTitle: prev.profile.targetRole || "Engineering",
            roleUrl: company.website,
            status: "Not yet",
            notes: "",
            draftedAt: now,
            events: [{ type: "Drafted", at: now, note: "HR contact" }],
          };
      return {
        ...prev,
        selectedFounderId: contact.id,
        step: 3,
        drafts: {
          ...prev.drafts,
          [contact.id]: {
            founderId: contact.id,
            contactName: contact.name,
            contactRole: contact.title,
            companyName: company.name,
            domain: company.domain,
            email: contact.email,
            roleTitle: prev.profile.targetRole || "Engineering",
            roleUrl: company.website,
            ...composed,
            updatedAt: now,
          },
        },
        tracker: {
          ...prev.tracker,
          [contact.id]: prev.tracker[contact.id] || "Not yet",
        },
        outreach: {
          ...prev.outreach,
          [contact.id]: record,
        },
      };
    });
  };

  const handleUpdateDraft = (
    contactId: string,
    patch: { subject?: string; body?: string; angle?: PitchAngle }
  ) => {
    setState((prev) => {
      const cur = prev.drafts[contactId];
      if (!cur) return prev;
      const nextSubject = patch.subject ?? cur.subject;
      const nextBody = patch.body ?? cur.body;
      const matchedStartup = startups.find(
        (s) =>
          s.name.toLowerCase() === (cur.companyName || "").toLowerCase() ||
          s.founders.some((f) => f.id === contactId)
      );
      const validation = validateDraftInBrowser(
        nextBody,
        prev.facts,
        cur.companyName || matchedStartup?.name || "",
        cur.contactName || "",
        matchedStartup?.openRoles || []
      );
      return {
        ...prev,
        drafts: {
          ...prev.drafts,
          [contactId]: {
            ...cur,
            subject: nextSubject,
            body: nextBody,
            angle: patch.angle ?? cur.angle,
            ...validation,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleRegenerateAngle = (contactId: string, angle: PitchAngle) => {
    const cur = state.drafts[contactId];
    if (!cur) return;

    let startup = startups.find((s) =>
      s.founders.some((f) => f.id === contactId)
    );
    let founder = startup?.founders.find((f) => f.id === contactId);
    const matchedRole =
      startup?.openRoles?.find((r) => r.title === cur.roleTitle) || null;

    if (!startup || !founder) {
      startup = {
        id: contactId,
        name: cur.companyName || "Company",
        domain: cur.domain || "",
        website: cur.roleUrl || "",
        description: "",
        sector: "Tech",
        stage: "Growth",
        fundingPublic: "",
        city: state.profile.location || "India",
        techStack: [],
        openRoles: [],
        provenance: "HR Contact Sheet",
        sourceUrl: "",
        retrievedAt: dbGeneratedAt,
        supportingSnippet: "",
        founders: [],
      };
      founder = {
        id: contactId,
        name: cur.contactName || "Hiring Lead",
        role: cur.contactRole || "Talent",
        roleType: "hr",
        bio: "",
        provenance: "HR Contact Sheet",
        sourceUrl: "",
        retrievedAt: dbGeneratedAt,
        supportingSnippet: "",
        facts: [],
        email: {
          address: cur.email || "",
          status: "published",
          confidence: 90,
          method: "hr_sheet",
        },
      };
    }

    const composed = composeTemplateInBrowser(
      state.profile,
      state.facts,
      startup,
      founder,
      matchedRole,
      angle
    );

    setState((prev) => ({
      ...prev,
      drafts: {
        ...prev.drafts,
        [contactId]: {
          ...cur,
          ...composed,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  };

  const handleMarkSent = (contactId: string, via: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const existing = prev.outreach[contactId];
      if (!existing) return prev;
      return {
        ...prev,
        tracker: { ...prev.tracker, [contactId]: "Sent" },
        outreach: {
          ...prev.outreach,
          [contactId]: {
            ...existing,
            status: "Sent",
            sentAt: now,
            events: [...existing.events, { type: "Opened send", at: now, note: via }],
          },
        },
      };
    });
  };

  const handleStatusChange = (contactId: string, status: ResponseStatus) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const existing = prev.outreach[contactId];
      if (!existing) return prev;
      return {
        ...prev,
        tracker: { ...prev.tracker, [contactId]: status },
        outreach: {
          ...prev.outreach,
          [contactId]: {
            ...existing,
            status,
            sentAt: status === "Sent" && !existing.sentAt ? now : existing.sentAt,
            events: [...existing.events, { type: `Status -> ${status}`, at: now }],
          },
        },
      };
    });
  };

  const handleNotesChange = (contactId: string, notes: string) => {
    setState((prev) => {
      const existing = prev.outreach[contactId];
      if (!existing) return prev;
      return {
        ...prev,
        outreach: {
          ...prev.outreach,
          [contactId]: { ...existing, notes },
        },
      };
    });
  };

  const handleDraftBumpFromTracker = (contactId: string) => {
    const rec = state.outreach[contactId];
    if (!rec) return;
    const bump = composeBumpEmail(
      rec.contactName,
      rec.companyName,
      rec.roleTitle,
      state.profile.name
    );
    const validation = validateDraftInBrowser(
      bump.body,
      state.facts,
      rec.companyName,
      rec.contactName,
      []
    );
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      selectedFounderId: contactId,
      step: 3,
      drafts: {
        ...prev.drafts,
        [contactId]: {
          ...(prev.drafts[contactId] || {
            founderId: contactId,
            contactName: rec.contactName,
            contactRole: rec.contactRole,
            companyName: rec.companyName,
            domain: rec.domain,
            email: rec.email,
            roleTitle: rec.roleTitle,
            roleUrl: rec.roleUrl,
          }),
          subject: bump.subject,
          body: bump.body,
          ...validation,
          updatedAt: now,
        },
      },
      outreach: {
        ...prev.outreach,
        [contactId]: {
          ...rec,
          events: [...rec.events, { type: "Drafted Day-4 bump", at: now }],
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
    setUploadedFileName("");
    setState(DEFAULT_STATE);
  };

  const hasUserData =
    state.step > 1 ||
    state.facts.length > 0 ||
    Object.keys(state.drafts).length > 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <KoalaCompanion />

      {/* Header: 4-Step Split Cockpit */}
      <header className="mb-6 space-y-3 border-b-2 border-black pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="nb-card bg-[#fde047] text-[#111111] px-3 py-1 text-xl font-black">
              KOALA
            </div>
            <span className="text-sm font-black uppercase">
              Step {state.step} of 4: {STEP_TITLES[state.step - 1]}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {state.step > 1 && (
              <button
                type="button"
                onClick={() => setStep(state.step - 1)}
                className="nb-btn flex items-center gap-1 bg-white px-3 py-1.5 text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            )}
            {hasUserData && (
              <>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="nb-btn bg-white px-3 py-1.5 text-xs"
                >
                  Export JSON
                </button>
                <button
                  type="button"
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
            const countBadge =
              num === 2 && rankedRoles.length > 0
                ? ` (${rankedRoles.length})`
                : num === 3 && Object.keys(state.drafts).length > 0
                ? ` (${Object.keys(state.drafts).length})`
                : num === 4 && Object.keys(state.outreach).length > 0
                ? ` (${Object.keys(state.outreach).length})`
                : "";
            return (
              <button
                key={title}
                type="button"
                onClick={() => setStep(num)}
                className={`nb-btn px-3 py-1.5 text-xs ${
                  active ? "bg-[#fde047] text-[#111111]" : "bg-white"
                }`}
              >
                {num}. {title}
                {countBadge}
              </button>
            );
          })}
        </nav>
      </header>

      {state.step === 1 && (
        <BackgroundWorkspace
          profile={state.profile}
          facts={state.facts}
          matchingCount={rankedRoles.length}
          parsingCv={parsingCv}
          uploadedFileName={uploadedFileName}
          onProfileChange={handleProfileChange}
          onCvUpload={handleCvUpload}
          onExtractFacts={handleExtractFacts}
          onFactsChange={handleFactsChange}
          onContinue={() => {
            if (state.facts.length === 0) handleExtractFacts();
            setStep(2);
          }}
        />
      )}

      {state.step === 2 && (
        <DiscoverWorkspace
          rankedRoles={rankedRoles}
          matchedHrCompanies={matchedHrCompanies}
          hrCompaniesByDomain={hrCompaniesByDomain}
          loadingDb={loadingDb}
          dbGeneratedAt={dbGeneratedAt}
          shortlistIds={state.shortlistIds}
          onToggleShortlist={handleToggleShortlist}
          onDraftBatchShortlist={handleDraftBatchShortlist}
          onDraftForFounder={handleDraftForFounder}
          onDraftForHr={handleDraftForHr}
          onHideRole={handleHideRole}
          onEditBackground={() => setStep(1)}
        />
      )}

      {state.step === 3 && (
        <EmailStudio
          drafts={state.drafts}
          activeContactId={state.selectedFounderId}
          facts={state.facts}
          profile={state.profile}
          startups={startups}
          outreach={state.outreach}
          onSelectContact={(id) =>
            setState((prev) => ({ ...prev, selectedFounderId: id }))
          }
          onUpdateDraft={handleUpdateDraft}
          onRegenerateAngle={handleRegenerateAngle}
          onMarkSent={handleMarkSent}
          onBackToDiscover={() => setStep(2)}
          onGoToTrack={() => setStep(4)}
        />
      )}

      {state.step === 4 && (
        <OutreachTracker
          outreach={state.outreach}
          onStatusChange={handleStatusChange}
          onNotesChange={handleNotesChange}
          onOpenDraft={(contactId) =>
            setState((prev) => ({
              ...prev,
              selectedFounderId: contactId,
              step: 3,
            }))
          }
          onDraftBump={handleDraftBumpFromTracker}
          onBackToDiscover={() => setStep(2)}
        />
      )}
    </div>
  );
}
