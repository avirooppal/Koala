"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  BellRing,
  Clock,
  Download,
  LayoutGrid,
  List,
  Mail,
} from "lucide-react";
import { OutreachRecord, ResponseStatus } from "@/core/types";

interface OutreachTrackerProps {
  outreach: Record<string, OutreachRecord>;
  onStatusChange: (contactId: string, status: ResponseStatus) => void;
  onNotesChange: (contactId: string, notes: string) => void;
  onOpenDraft: (contactId: string) => void;
  onDraftBump: (contactId: string) => void;
  onBackToDiscover: () => void;
}

const STATUSES: ResponseStatus[] = [
  "Not yet",
  "Sent",
  "Yes, replied",
  "Meeting booked",
  "No reply",
];

const STATUS_COLORS: Record<ResponseStatus, string> = {
  "Not yet": "bg-[#fde047]",
  Sent: "bg-[#93c5fd]",
  "Yes, replied": "bg-[#4ade80]",
  "Meeting booked": "bg-[#86efac]",
  "No reply": "bg-[#e5e7eb]",
};

const FOUR_DAYS_MS = 4 * 24 * 60 * 60 * 1000;

export function OutreachTracker({
  outreach,
  onStatusChange,
  onNotesChange,
  onOpenDraft,
  onDraftBump,
  onBackToDiscover,
}: OutreachTrackerProps) {
  const [viewMode, setViewMode] = useState<"table" | "board">("table");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const records = useMemo(() => {
    return Object.values(outreach).sort(
      (a, b) =>
        new Date(b.sentAt || b.draftedAt).getTime() -
        new Date(a.sentAt || a.draftedAt).getTime()
    );
  }, [outreach]);

  const followUpsDue = useMemo(() => {
    const now = Date.now();
    return records.filter((r) => {
      if (r.status !== "Sent") return false;
      const refTime = new Date(r.sentAt || r.draftedAt).getTime();
      return now - refTime >= FOUR_DAYS_MS;
    });
  }, [records]);

  const stats = useMemo(() => {
    const total = records.length;
    const sent = records.filter((r) => r.status !== "Not yet").length;
    const replied = records.filter(
      (r) => r.status === "Yes, replied" || r.status === "Meeting booked"
    ).length;
    const meetings = records.filter((r) => r.status === "Meeting booked").length;
    const replyRate = sent > 0 ? Math.round((replied / sent) * 100) : 0;
    return { total, sent, replied, meetings, replyRate };
  }, [records]);

  const handleExportCsv = () => {
    const headers = [
      "Contact",
      "Role",
      "Company",
      "Email",
      "Target Job",
      "Status",
      "Drafted At",
      "Sent At",
      "Notes",
    ];
    const escape = (v: string) => `"${(v || "").replace(/"/g, '""')}"`;
    const rows = records.map((r) =>
      [
        r.contactName,
        r.contactRole,
        r.companyName,
        r.email,
        r.roleTitle,
        r.status,
        r.draftedAt,
        r.sentAt || "",
        r.notes,
      ]
        .map(escape)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `koala-outreach-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToDiscover}
            className="nb-btn bg-white text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Discover
          </button>
          <h1 className="text-xl font-black">4. Outreach Tracker</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex border-2 border-black bg-white">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`px-2.5 py-1.5 text-xs font-black flex items-center gap-1 ${
                viewMode === "table" ? "bg-[#fde047]" : "bg-white"
              }`}
            >
              <List className="h-3.5 w-3.5" /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={`border-l-2 border-black px-2.5 py-1.5 text-xs font-black flex items-center gap-1 ${
                viewMode === "board" ? "bg-[#fde047]" : "bg-white"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </button>
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="nb-btn bg-white text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Funnel Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Total Drafts", value: stats.total, bg: "bg-white" },
          { label: "Sent", value: stats.sent, bg: "bg-[#dbeafe]" },
          { label: "Replied", value: stats.replied, bg: "bg-[#dcfce7]" },
          { label: "Meetings", value: stats.meetings, bg: "bg-[#4ade80]" },
          { label: "Reply Rate", value: `${stats.replyRate}%`, bg: "bg-[#fde047]" },
        ].map((s) => (
          <div key={s.label} className={`nb-card p-3 ${s.bg}`}>
            <p className="text-[11px] font-bold uppercase text-[#404040]">{s.label}</p>
            <p className="text-2xl font-black mt-0.5">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Follow-Up Due Priority Strip */}
      {followUpsDue.length > 0 && (
        <section className="nb-card bg-[#ffedd5] p-4 space-y-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#111111]" />
            <h2 className="text-sm font-black">
              Follow-Up Due ({followUpsDue.length} sent 4+ days ago with no reply)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {followUpsDue.map((r) => (
              <div
                key={r.contactId}
                className="flex items-center gap-2 border-2 border-black bg-white px-3 py-1.5 text-xs"
              >
                <span className="font-black">
                  {r.contactName} @ {r.companyName}
                </span>
                <button
                  type="button"
                  onClick={() => onDraftBump(r.contactId)}
                  className="border-2 border-black bg-[#fde047] px-2 py-0.5 text-[11px] font-black hover:bg-[#facc15]"
                >
                  Draft Day-4 Bump →
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {records.length === 0 ? (
        <section className="nb-card p-8 text-center space-y-3">
          <p className="text-base font-black">No outreach tracked yet</p>
          <p className="text-sm text-[#404040]">
            Draft an email to any founder or HR lead and it will appear here automatically.
          </p>
          <button
            type="button"
            onClick={onBackToDiscover}
            className="nb-btn bg-[#fde047] text-xs"
          >
            Discover Matches →
          </button>
        </section>
      ) : viewMode === "table" ? (
        <section className="nb-card overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-black bg-[#FFFDF5] text-[11px] uppercase">
                <th className="p-3 font-black">Person & Company</th>
                <th className="p-3 font-black">Role & Email</th>
                <th className="p-3 font-black">Status</th>
                <th className="p-3 font-black">Notes</th>
                <th className="p-3 font-black text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => {
                const isExpanded = expandedId === r.contactId;
                return (
                  <tr
                    key={r.contactId}
                    className="border-b-2 border-black last:border-b-0 bg-white align-top"
                  >
                    <td className="p-3">
                      <p className="font-black text-sm">{r.contactName}</p>
                      <p className="text-[11px] font-bold text-[#404040]">
                        {r.contactRole} · {r.companyName}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : r.contactId)
                        }
                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono underline text-[#525252]"
                      >
                        <Clock className="h-3 w-3" />
                        {r.events.length} event{r.events.length === 1 ? "" : "s"}
                      </button>
                      {isExpanded && (
                        <ul className="mt-2 space-y-1 border-l-2 border-black pl-2 text-[10px] font-mono text-[#404040]">
                          {r.events.map((ev, i) => (
                            <li key={i}>
                              {new Date(ev.at).toLocaleDateString()} — {ev.type}
                              {ev.note ? ` (${ev.note})` : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="p-3">
                      <p className="font-bold">{r.roleTitle || "General"}</p>
                      <p className="font-mono text-[11px] text-[#404040]">{r.email}</p>
                    </td>
                    <td className="p-3">
                      <select
                        value={r.status}
                        onChange={(e) =>
                          onStatusChange(r.contactId, e.target.value as ResponseStatus)
                        }
                        className={`border-2 border-black px-2 py-1 text-xs font-black ${STATUS_COLORS[r.status]}`}
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-white">
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3 min-w-[200px]">
                      <input
                        className="nb-input w-full py-1 text-xs"
                        placeholder="Add follow-up note..."
                        value={r.notes}
                        onChange={(e) => onNotesChange(r.contactId, e.target.value)}
                      />
                    </td>
                    <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenDraft(r.contactId)}
                        className="nb-btn bg-[#fde047] px-2.5 py-1 text-[11px]"
                      >
                        <Mail className="h-3 w-3" /> Email
                      </button>
                      <button
                        type="button"
                        onClick={() => onDraftBump(r.contactId)}
                        className="nb-btn bg-white px-2.5 py-1 text-[11px]"
                      >
                        Bump
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : (
        /* KANBAN BOARD VIEW */
        <div className="grid gap-3 md:grid-cols-5">
          {STATUSES.map((st) => {
            const colRecords = records.filter((r) => r.status === st);
            return (
              <div key={st} className="nb-card bg-[#FFFDF5] p-3 space-y-2">
                <div className="flex items-center justify-between border-b-2 border-black pb-1.5">
                  <span className={`nb-badge ${STATUS_COLORS[st]}`}>{st}</span>
                  <span className="text-xs font-mono font-black">{colRecords.length}</span>
                </div>
                <div className="space-y-2">
                  {colRecords.map((r) => (
                    <div
                      key={r.contactId}
                      className="border-2 border-black bg-white p-2.5 space-y-1.5 shadow-[2px_2px_0_#111]"
                    >
                      <p className="text-xs font-black">{r.contactName}</p>
                      <p className="text-[11px] font-bold text-[#404040]">
                        {r.companyName}
                      </p>
                      <p className="text-[10px] font-mono text-[#525252] truncate">
                        {r.roleTitle}
                      </p>
                      <div className="flex items-center justify-between gap-1 pt-1">
                        <select
                          value={r.status}
                          onChange={(e) =>
                            onStatusChange(r.contactId, e.target.value as ResponseStatus)
                          }
                          className="border border-black bg-[#FAF8F2] px-1 py-0.5 text-[10px] font-bold"
                        >
                          {STATUSES.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => onOpenDraft(r.contactId)}
                          className="border border-black bg-[#fde047] px-1.5 py-0.5 text-[10px] font-black"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                  {colRecords.length === 0 && (
                    <p className="text-[11px] text-[#737373] italic py-2 text-center">
                      Empty
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
