"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Info } from "lucide-react";
import { RankedRoleMatch } from "@/core/engine";
import { HrCompany, OpenRole } from "@/core/types";
import { ProfileDrawer } from "./ProfileDrawer";

interface DiscoverWorkspaceProps {
  rankedRoles: RankedRoleMatch[];
  matchedHrCompanies: Array<{
    company: HrCompany;
    score: number;
    reasons: Array<{ label: string; kind: string }>;
  }>;
  hrCompaniesByDomain: Map<string, HrCompany>;
  loadingDb: boolean;
  dbGeneratedAt: string;
  shortlistIds: string[];
  onToggleShortlist: (roleKey: string) => void;
  onDraftBatchShortlist: (matches: RankedRoleMatch[]) => void;
  onDraftForFounder: (match: RankedRoleMatch, explicitRole?: OpenRole) => void;
  onDraftForHr: (company: HrCompany, contact: HrCompany["contacts"][number]) => void;
  onHideRole: (roleKey: string) => void;
  onEditBackground: () => void;
}

export function DiscoverWorkspace({
  rankedRoles,
  matchedHrCompanies,
  hrCompaniesByDomain,
  loadingDb,
  dbGeneratedAt,
  shortlistIds,
  onToggleShortlist,
  onDraftBatchShortlist,
  onDraftForFounder,
  onDraftForHr,
  onHideRole,
  onEditBackground,
}: DiscoverWorkspaceProps) {
  const [matchTab, setMatchTab] = useState<"jobs" | "hr">("jobs");
  const [sectorFilter, setSectorFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [maxDaysAgo, setMaxDaysAgo] = useState<number>(0);
  const [searchQ, setSearchQ] = useState("");
  const [focusedIdx, setFocusedIdx] = useState<number>(0);
  const [drawerMatch, setDrawerMatch] = useState<RankedRoleMatch | null>(null);
  const [openBreakdownKey, setOpenBreakdownKey] = useState<string | null>(null);

  const filteredRoles = useMemo(() => {
    return rankedRoles.filter((item) => {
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
      return true;
    });
  }, [rankedRoles, sectorFilter, cityFilter, maxDaysAgo, searchQ]);

  const filteredHr = useMemo(() => {
    return matchedHrCompanies.filter(({ company }) => {
      if (sectorFilter && company.sector !== sectorFilter) return false;
      if (cityFilter && company.city !== cityFilter) return false;
      if (searchQ) {
        const hay = `${company.name} ${company.sector} ${company.city} ${company.contacts.map((x) => x.name).join(" ")}`.toLowerCase();
        if (!hay.includes(searchQ.toLowerCase())) return false;
      }
      return true;
    });
  }, [matchedHrCompanies, sectorFilter, cityFilter, searchQ]);

  // Facet counts for quick-filter pills
  const sectorCounts = useMemo(() => {
    const map = new Map<string, number>();
    const list = matchTab === "jobs" ? rankedRoles.map((r) => r.startup.sector) : matchedHrCompanies.map((c) => c.company.sector);
    for (const s of list) map.set(s, (map.get(s) || 0) + 1);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [matchTab, rankedRoles, matchedHrCompanies]);

  const visibleRoles = filteredRoles.slice(0, 60);

  // Keyboard triage: J/K move focus, Enter opens drawer, S shortlists, H hides, Esc closes drawer
  useEffect(() => {
    if (matchTab !== "jobs") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape" && drawerMatch) {
        setDrawerMatch(null);
        return;
      }
      if (visibleRoles.length === 0) return;
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIdx((i) => Math.min(visibleRoles.length - 1, i + 1));
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && !drawerMatch) {
        const cur = visibleRoles[focusedIdx];
        if (cur) setDrawerMatch(cur);
      } else if (e.key === "s" || e.key === "S") {
        const cur = visibleRoles[focusedIdx];
        if (cur) {
          onToggleShortlist(`${cur.startup.id}-${cur.role.source}-${cur.role.externalId}`);
        }
      } else if (e.key === "h" || e.key === "H") {
        const cur = visibleRoles[focusedIdx];
        if (cur) {
          onHideRole(`${cur.startup.id}-${cur.role.source}-${cur.role.externalId}`);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [matchTab, visibleRoles, focusedIdx, drawerMatch, onToggleShortlist, onHideRole]);

  const shortlistedMatches = useMemo(() => {
    const set = new Set(shortlistIds);
    return rankedRoles.filter((m) =>
      set.has(`${m.startup.id}-${m.role.source}-${m.role.externalId}`)
    );
  }, [rankedRoles, shortlistIds]);

  return (
    <section className="space-y-4 pb-16">
      {/* Control Bar */}
      <div className="nb-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-neutral-600">Match against</span>
            <button
              onClick={() => setMatchTab("jobs")}
              className={`nb-btn px-3 py-1.5 text-xs ${
                matchTab === "jobs" ? "bg-[#fde047]" : "bg-white"
              }`}
            >
              Jobs &amp; Founders ({rankedRoles.length})
            </button>
            <button
              onClick={() => setMatchTab("hr")}
              className={`nb-btn px-3 py-1.5 text-xs ${
                matchTab === "hr" ? "bg-[#fde047]" : "bg-white"
              }`}
            >
              HR Contacts ({matchedHrCompanies.length})
            </button>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-600">
            <span className="hidden lg:inline">Keys: J/K move · Enter profile · S shortlist · H hide</span>
            <button onClick={onEditBackground} className="nb-btn bg-white px-2.5 py-1 text-xs text-[#111111]">
              Edit CV
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/15 text-xs">
          <div className="flex flex-wrap gap-2">
            <input
              className="nb-input py-1 text-xs min-w-[190px]"
              placeholder="Search role, company, founder..."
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
              <option value="Hyderabad">Hyderabad</option>
              <option value="Chennai">Chennai</option>
            </select>
            {matchTab === "jobs" && (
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
            )}
          </div>
          <span className="font-mono font-bold text-[#111111]">
            {matchTab === "jobs"
              ? `${filteredRoles.length} open roles`
              : `${filteredHr.length} companies`}{" "}
            · as of {dbGeneratedAt ? dbGeneratedAt.slice(0, 10) : "today"}
          </span>
        </div>

        {/* Faceted Sector Pills with Counts */}
        {sectorCounts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setSectorFilter("")}
              className={`border border-black px-2 py-0.5 text-[11px] font-bold ${
                sectorFilter === "" ? "bg-black text-white" : "bg-white"
              }`}
            >
              All Sectors
            </button>
            {sectorCounts.map(([sec, cnt]) => (
              <button
                key={sec}
                onClick={() => setSectorFilter(sectorFilter === sec ? "" : sec)}
                className={`border border-black px-2 py-0.5 text-[11px] font-bold ${
                  sectorFilter === sec ? "bg-[#fde047]" : "bg-white hover:bg-neutral-100"
                }`}
              >
                {sec} ({cnt})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results Grid */}
      {loadingDb ? (
        <div className="nb-card p-6 text-sm font-bold">Loading matches...</div>
      ) : matchTab === "jobs" ? (
        visibleRoles.length === 0 ? (
          <div className="nb-card p-8 text-center space-y-3">
            <div className="text-lg font-black">No matching openings right now</div>
            <p className="text-xs text-neutral-700">
              Only companies with India/Remote open roles matching your CV skills or target role appear here.
            </p>
            <button onClick={onEditBackground} className="nb-btn bg-[#fde047] px-4 py-2 text-xs">
              ← Edit skills or target role
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleRoles.map((item, idx) => {
              const role = item.role;
              const roleKey = `${item.startup.id}-${role.source}-${role.externalId}`;
              const isShortlisted = shortlistIds.includes(roleKey);
              const isFocused = idx === focusedIdx;
              const showBreakdown = openBreakdownKey === roleKey;

              return (
                <div
                  key={roleKey}
                  onClick={() => setFocusedIdx(idx)}
                  className={`nb-card relative flex flex-col justify-between p-4 bg-white text-[#111111] ${
                    isFocused ? "ring-2 ring-black ring-offset-2" : ""
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-neutral-700">
                        {item.startup.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenBreakdownKey(showBreakdown ? null : roleKey);
                        }}
                        className="nb-badge flex items-center gap-1 bg-[#4ade80] text-[#111111] shrink-0 cursor-pointer"
                        title="Click for score breakdown"
                      >
                        {item.score}% match <Info className="h-3 w-3" />
                      </button>
                    </div>

                    {showBreakdown && (
                      <div className="border-2 border-black bg-[#fef9c3] p-2 font-mono text-[10px] space-y-0.5">
                        <div className="font-black uppercase">Score Math</div>
                        <div>
                          Skill IDF: +{item.scoreBreakdown.skillPts} · Semantic: +{item.scoreBreakdown.semanticPts}
                        </div>
                        <div>
                          Role Family: +{item.scoreBreakdown.familyPts} · City/Remote: +{item.scoreBreakdown.locationPts}
                        </div>
                        {item.scoreBreakdown.seniorityPenalty < 0 && (
                          <div className="text-red-700 font-bold">
                            Seniority Guardrail: {item.scoreBreakdown.seniorityPenalty}
                          </div>
                        )}
                      </div>
                    )}

                    <h3
                      onClick={() => setDrawerMatch(item)}
                      className="cursor-pointer text-base font-black leading-snug hover:underline"
                    >
                      {role.title}
                    </h3>

                    <div className="text-xs text-neutral-700">
                      {role.location || item.startup.city} · {item.startup.sector} · {role.source}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {item.reasons.map((r, i) => (
                        <span key={i} className="nb-badge bg-[#fde047] text-[#111111]">
                          {r.label}
                        </span>
                      ))}
                    </div>

                    <div className="border-t border-black/20 pt-2 text-[11px] font-mono text-[#111111] space-y-0.5">
                      <div className="font-bold truncate">
                        Founder: {item.founder.name} ({item.founder.role})
                      </div>
                      <div className="truncate text-neutral-800">{item.founder.email.address}</div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-1.5 pt-2 border-t border-black/15">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleShortlist(roleKey)}
                        className={`nb-btn flex items-center gap-1 px-2 py-1 text-[11px] ${
                          isShortlisted ? "bg-[#4ade80]" : "bg-white"
                        }`}
                      >
                        {isShortlisted && <Check className="h-3 w-3" />}
                        {isShortlisted ? "Saved" : "+ Shortlist"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDraftForFounder(item, role)}
                        className="nb-btn bg-[#fde047] px-2 py-1 text-[11px]"
                      >
                        Draft
                      </button>
                      <a
                        href={role.url}
                        target="_blank"
                        rel="noreferrer"
                        className="nb-btn bg-white px-2 py-1 text-[11px]"
                      >
                        Apply ↗
                      </a>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onHideRole(roleKey)}
                        className="text-[11px] text-neutral-500 hover:underline"
                      >
                        Hide
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawerMatch(item)}
                        className="text-xs font-bold underline"
                      >
                        Profile →
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredHr.length === 0 ? (
        <div className="nb-card p-8 text-center space-y-3">
          <div className="text-lg font-black">No matching companies right now</div>
          <p className="text-xs text-neutral-700">
            Add interests (e.g. Fintech, AI/ML, SaaS) or city in your background to match HR lists.
          </p>
          <button onClick={onEditBackground} className="nb-btn bg-[#fde047] px-4 py-2 text-xs">
            ← Edit background
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredHr.slice(0, 60).map(({ company, score, reasons }) => (
            <div
              key={company.id}
              className="nb-card flex flex-col justify-between p-4 bg-white text-[#111111]"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-700">
                    {company.sector} · {company.city}
                  </span>
                  <span className="nb-badge bg-[#4ade80] shrink-0">{score}% match</span>
                </div>
                <h3 className="text-base font-black leading-snug">{company.name}</h3>
                <p className="text-xs text-neutral-700 line-clamp-2">{company.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {reasons.map((r, i) => (
                    <span key={i} className="nb-badge bg-[#fde047]">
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
                        <div className="font-bold truncate">{hr.name}</div>
                        <div className="text-neutral-600 truncate">{hr.title}</div>
                        <div className="font-mono font-bold truncate">{hr.email}</div>
                      </div>
                      <button
                        onClick={() => onDraftForHr(company, hr)}
                        className="nb-btn bg-[#fde047] px-2 py-1 text-[10px] shrink-0"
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

      {/* Sticky Batch Shortlist Bar */}
      {shortlistedMatches.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-4 border-2 border-black bg-[#fde047] px-5 py-2.5 shadow-[4px_4px_0px_#111111]">
          <span className="text-xs font-black">
            {shortlistedMatches.length} founder{shortlistedMatches.length === 1 ? "" : "s"} shortlisted
          </span>
          <button
            type="button"
            onClick={() => onDraftBatchShortlist(shortlistedMatches)}
            className="nb-btn bg-[#4ade80] px-3 py-1 text-xs"
          >
            Draft All {shortlistedMatches.length} Emails →
          </button>
        </div>
      )}

      {/* Slide-Over Profile Drawer (preserves scroll & filter state!) */}
      <ProfileDrawer
        match={drawerMatch}
        hrCompany={drawerMatch ? hrCompaniesByDomain.get(drawerMatch.startup.domain) || null : null}
        dbGeneratedAt={dbGeneratedAt}
        isShortlisted={
          drawerMatch
            ? shortlistIds.includes(
                `${drawerMatch.startup.id}-${drawerMatch.role.source}-${drawerMatch.role.externalId}`
              )
            : false
        }
        onClose={() => setDrawerMatch(null)}
        onToggleShortlist={() => {
          if (!drawerMatch) return;
          onToggleShortlist(
            `${drawerMatch.startup.id}-${drawerMatch.role.source}-${drawerMatch.role.externalId}`
          );
        }}
        onDraftForFounder={(r) => {
          if (!drawerMatch) return;
          onDraftForFounder(drawerMatch, r);
          setDrawerMatch(null);
        }}
        onDraftForHr={(comp, hr) => {
          onDraftForHr(comp, hr);
          setDrawerMatch(null);
        }}
      />
    </section>
  );
}
