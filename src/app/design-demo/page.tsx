"use client";

import { useState } from "react";
import { CheckCircle2, Mail, Send, User, Users } from "lucide-react";

export default function DesignDemoPage() {
  const [tab, setTab] = useState<"a" | "b">("a");
  const [showToast, setShowToast] = useState(true);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-2xl font-black">KOALA — Neo-Brutalist Primitives Demo</h1>

      {/* Stepper */}
      <div className="flex flex-wrap gap-2">
        {[
          { label: "1. Background", icon: User, active: true },
          { label: "2. People", icon: Users, active: false },
          { label: "3. Emails", icon: Mail, active: false },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.label}
              className={`nb-btn flex items-center gap-1.5 px-3 py-1.5 text-sm ${
                s.active ? "bg-[var(--accent-primary)]" : "bg-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Card + Buttons + Badges */}
      <div className="nb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="nb-badge bg-[var(--status-verified)]">verified</span>
          <span className="nb-badge bg-[var(--status-likely)]">likely</span>
          <span className="nb-badge bg-[var(--status-guessed)]">guessed</span>
          <span className="nb-badge bg-[var(--status-unknown)]">unknown</span>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setShowToast(true)}
            className="nb-btn flex items-center gap-1.5 bg-[var(--accent-primary)] px-4 py-2 text-sm"
          >
            <Send className="h-4 w-4" />
            Primary Button
          </button>
          <button className="nb-btn bg-white px-4 py-2 text-sm">
            Secondary Button
          </button>
        </div>

        {/* Inputs */}
        <div className="grid gap-3 md:grid-cols-2">
          <input className="nb-input text-sm" placeholder="Input primitive..." />
          <textarea
            rows={2}
            className="nb-input text-sm"
            placeholder="Textarea primitive..."
          />
        </div>

        {/* Tabs */}
        <div>
          <div className="flex gap-2 border-b-2 border-black pb-2">
            <button
              onClick={() => setTab("a")}
              className={`nb-btn px-3 py-1 text-xs ${
                tab === "a" ? "bg-[var(--accent-primary)]" : "bg-white"
              }`}
            >
              Tab A
            </button>
            <button
              onClick={() => setTab("b")}
              className={`nb-btn px-3 py-1 text-xs ${
                tab === "b" ? "bg-[var(--accent-primary)]" : "bg-white"
              }`}
            >
              Tab B
            </button>
          </div>
          <div className="pt-2 text-xs font-mono">
            Active tab: {tab.toUpperCase()}
          </div>
        </div>

        {/* Table Row */}
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b-2 border-black bg-neutral-100">
              <th className="p-2 font-black">Founder</th>
              <th className="p-2 font-black">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-black">
              <td className="p-2 font-bold">Rajat Deshpande (FinBox)</td>
              <td className="p-2">
                <span className="nb-badge bg-[var(--status-likely)]">likely</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Toast */}
      {showToast && (
        <div className="nb-card flex items-center justify-between bg-[var(--status-verified)] p-3 text-xs font-bold">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            Toast primitive: All tokens loaded from web/design-tokens.css
          </span>
          <button onClick={() => setShowToast(false)} className="underline">
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
