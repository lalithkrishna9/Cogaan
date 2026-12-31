import Link from "next/link";
import { notFound } from "next/navigation";
import { FileSpreadsheet, ArrowLeft, Download, ShieldCheck, Database, Users, Trophy, History } from "lucide-react";
import { DataStore } from "@/services/data-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventAdminExportsPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) notFound();

  const eid = encodeURIComponent(event.id);
  const exportsList = [
    {
      title: "Player-Wise Game Points Report (Consolidated Matrix)",
      description:
        "Every participant in rows, with dynamic columns for each game in this event and their best points, plus Total Points.",
      href: `/api/admin/exports/player-points?eventId=${eid}`,
      badge: "CONSOLIDATED MATRIX",
      color: "border-cogaan-gold text-cogaan-gold",
      icon: Trophy,
    },
    {
      title: "Official Leaderboard Standings",
      description: "Standings for this event ranked by total points, tie-breaker order, and games played.",
      href: `/api/admin/exports/leaderboard?eventId=${eid}`,
      badge: "LEADERBOARD",
      color: "border-neon-cyan text-neon-cyan",
      icon: Trophy,
    },
    {
      title: "Registered Participants Roster",
      description:
        "Participants registered for this event with normalized roll numbers, emails, phone numbers, discovery sources, and status.",
      href: `/api/admin/exports/players?eventId=${eid}`,
      badge: "ROSTER",
      color: "border-emerald-500 text-emerald-400",
      icon: Users,
    },
    {
      title: "Complete Score History Audit",
      description:
        "Chronological list of score attempts recorded for this event, including raw scores, points, method, and volunteer attribution.",
      href: `/api/admin/exports/scores?eventId=${eid}`,
      badge: "SCORE HISTORY",
      color: "border-neon-violet text-neon-violet",
      icon: Database,
    },
    {
      title: "Volunteer Activity & Correction Audit",
      description: "Consolidated event log of volunteer actions, correction requests, and admin decisions.",
      href: `/api/admin/exports/volunteer-activity?eventId=${eid}`,
      badge: "ACTIVITY LOG",
      color: "border-amber-500 text-amber-400",
      icon: History,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <div>
        <Link
          href={`/events/${event.slug}/admin`}
          className="inline-flex items-center gap-1.5 text-xs text-cogaan-gold hover:underline font-mono mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {event.name} Dashboard
        </Link>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-3">
          <FileSpreadsheet className="w-7 h-7 text-emerald-400" />
          <span>Excel Exports — {event.name}</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Download event-scoped XLSX workbooks with frozen headers, auto-filters, and formula injection protection.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {exportsList.map((exp, idx) => (
          <div
            key={idx}
            className="bg-arcade-surface border border-arcade-border rounded-2xl p-6 relative overflow-hidden crt-scanlines flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className={`pixel-badge text-[10px] px-2 py-0.5 rounded border ${exp.color}`}>
                  {exp.badge}
                </span>
                <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
              </div>
              <h3 className="text-base font-bold text-white mb-2">{exp.title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-6">{exp.description}</p>
            </div>

            <a
              href={exp.href}
              className="w-full py-2.5 px-4 bg-arcade-card hover:bg-arcade-border border border-arcade-border text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all hover:border-emerald-500/60 shadow-md"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Download XLSX Report</span>
            </a>
          </div>
        ))}
      </div>

      <div className="p-5 bg-arcade-card/50 border border-arcade-border/80 rounded-2xl text-xs space-y-2 text-slate-400">
        <div className="flex items-center gap-2 text-white font-bold">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Data Sanitization & Scope</span>
        </div>
        <p>• Each export includes data for <strong>{event.name}</strong> only.</p>
        <p>• String cells starting with `=`, `+`, `-`, or `@` are sanitized to prevent Excel formula injection.</p>
        <p>• University Roll Numbers and Phone Numbers are explicitly formatted as text to preserve leading zeros.</p>
      </div>
    </div>
  );
}
