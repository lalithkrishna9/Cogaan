"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  Gamepad2,
  Trophy,
  History,
  FileSpreadsheet,
  CheckSquare,
  ArrowUpRight,
  ArrowLeft,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { PublicEvent } from "@/types/database";
import { FlushDatabaseModal } from "@/components/admin/FlushDatabaseModal";

export function AdminDashboardClient({ event }: { event: PublicEvent }) {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [showFlushModal, setShowFlushModal] = useState(false);

  const base = `/events/${event.slug}/admin`;

  useEffect(() => {
    fetchStats();
  }, [event.id]);

  async function fetchStats() {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/dashboard-stats?eventId=${encodeURIComponent(event.id)}&_t=${Date.now()}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.success) {
        setStats(data.stats);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function handleExportPlayerWise() {
    setExporting(true);
    try {
      const res = await fetch(`/api/admin/exports/player-points?eventId=${encodeURIComponent(event.id)}`);
      if (!res.ok) throw new Error("Failed to generate report");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const today = new Date().toISOString().split("T")[0];
      a.download = `${event.slug}_player_points_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.message || "Export error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-arcade-surface border border-arcade-border rounded-2xl relative overflow-hidden crt-scanlines">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs text-cogaan-gold hover:underline font-mono mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Events
          </Link>
          <div className="flex items-center gap-2 mb-1">
            <span className="pixel-badge px-2.5 py-0.5 bg-rose-950/80 text-rose-400 border border-rose-800 text-xs">
              EVENT ADMIN
            </span>
            <span className="text-xs text-slate-400 font-mono">/events/{event.slug}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-wide">
            {event.name}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage participants, games, corrections, activity, and exports for this event.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`${base}/volunteer-activity`}
            className="px-4 py-2.5 bg-neon-violet hover:bg-violet-600 text-white rounded-xl font-bold text-sm shadow-violet flex items-center gap-2 transition-all"
          >
            <History className="w-4 h-4" />
            <span>Volunteer Activity</span>
            <ArrowUpRight className="w-4 h-4 opacity-70" />
          </Link>

          <button
            onClick={handleExportPlayerWise}
            disabled={exporting}
            className="px-4 py-2.5 bg-cogaan-gold hover:bg-amber-400 text-black rounded-xl font-bold text-sm shadow-neon flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{exporting ? "Generating..." : "Export Player Points"}</span>
          </button>

          <button
            onClick={() => setShowFlushModal(true)}
            className="px-4 py-2.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800 rounded-xl font-bold text-sm flex items-center gap-2 transition-all"
          >
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span>Flush Event</span>
          </button>

          <button
            onClick={fetchStats}
            title="Refresh statistics"
            className="p-2.5 bg-arcade-card hover:bg-arcade-border text-slate-300 rounded-xl border border-arcade-border transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-arcade-surface border border-arcade-border/80 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-mono uppercase tracking-wider">Participants</span>
            <Users className="w-4 h-4 text-cogaan-gold" />
          </div>
          <div className="text-3xl font-black text-white font-mono">
            {loading ? "..." : stats?.totalPlayers ?? 0}
          </div>
          <p className="text-xs text-slate-500 mt-1">{stats?.activePlayers ?? 0} active</p>
        </div>

        <div className="p-5 bg-arcade-surface border border-arcade-border/80 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-mono uppercase tracking-wider">Active Games</span>
            <Gamepad2 className="w-4 h-4 text-neon-cyan" />
          </div>
          <div className="text-3xl font-black text-white font-mono">
            {loading ? "..." : stats?.activeGames ?? 0}
          </div>
          <p className="text-xs text-slate-500 mt-1">of {stats?.totalGames ?? 0} total games</p>
        </div>

        <div className="p-5 bg-arcade-surface border border-arcade-border/80 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-mono uppercase tracking-wider">Score Attempts</span>
            <Trophy className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-white font-mono">
            {loading ? "..." : stats?.totalAttempts ?? 0}
          </div>
          <p className="text-xs text-slate-500 mt-1">Submissions recorded</p>
        </div>

        <div className="p-5 bg-arcade-surface border border-arcade-border/80 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-mono uppercase tracking-wider">Pending Corrections</span>
            <CheckSquare className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-amber-400 font-mono">
            {loading ? "..." : stats?.pendingCorrections ?? 0}
          </div>
          <Link
            href={`${base}/correction-requests`}
            className="text-xs text-amber-300/80 hover:text-amber-200 underline mt-1 inline-block"
          >
            Review approval queue →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Link
          href={`${base}/players`}
          className="p-6 bg-arcade-surface border border-arcade-border/80 hover:border-cogaan-gold/50 rounded-2xl group transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-cogaan-gold/10 border border-cogaan-gold/30 flex items-center justify-center text-cogaan-gold mb-4 group-hover:scale-105 transition-transform">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white group-hover:text-cogaan-gold transition-colors flex items-center justify-between">
            <span>Participants</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-cogaan-gold" />
          </h3>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Add participants one by one or via Excel import. Reuses existing roll numbers without duplicates.
          </p>
        </Link>

        <Link
          href={`${base}/games`}
          className="p-6 bg-arcade-surface border border-arcade-border/80 hover:border-neon-cyan/50 rounded-2xl group transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-neon-cyan/10 border border-neon-cyan/30 flex items-center justify-center text-neon-cyan mb-4 group-hover:scale-105 transition-transform">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white group-hover:text-neon-cyan transition-colors flex items-center justify-between">
            <span>Games & Scoring Rules</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-neon-cyan" />
          </h3>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Create games, toggle status, and configure non-overlapping score-to-points ranges.
          </p>
        </Link>

        <Link
          href={`${base}/correction-requests`}
          className="p-6 bg-arcade-surface border border-arcade-border/80 hover:border-amber-500/50 rounded-2xl group transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4 group-hover:scale-105 transition-transform">
            <CheckSquare className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white group-hover:text-amber-400 transition-colors flex items-center justify-between">
            <span>Score Correction Queue</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400" />
          </h3>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Review volunteer correction requests and approve/reject updates atomically for this event.
          </p>
        </Link>

        <Link
          href={`${base}/volunteer-activity`}
          className="p-6 bg-arcade-surface border border-arcade-border/80 hover:border-neon-violet/50 rounded-2xl group transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-neon-violet/10 border border-neon-violet/30 flex items-center justify-center text-neon-violet mb-4 group-hover:scale-105 transition-transform">
            <History className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white group-hover:text-neon-violet transition-colors flex items-center justify-between">
            <span>Volunteer Activity Center</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-neon-violet" />
          </h3>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Consolidated log of score entries, corrections, and volunteer metrics for this event.
          </p>
        </Link>

        <Link
          href={`${base}/exports`}
          className="p-6 bg-arcade-surface border border-arcade-border/80 hover:border-emerald-500/50 rounded-2xl group transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-4 group-hover:scale-105 transition-transform">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white group-hover:text-emerald-400 transition-colors flex items-center justify-between">
            <span>Excel Exports</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400" />
          </h3>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Download event-scoped XLSX reports for points matrix, leaderboard, roster, scores, and volunteer activity.
          </p>
        </Link>

        <Link
          href={`/events/${event.slug}/leaderboard`}
          className="p-6 bg-arcade-surface border border-arcade-border/80 hover:border-cogaan-gold/50 rounded-2xl group transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-cogaan-gold/10 border border-cogaan-gold/30 flex items-center justify-center text-cogaan-gold mb-4 group-hover:scale-105 transition-transform">
            <Trophy className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white group-hover:text-cogaan-gold transition-colors flex items-center justify-between">
            <span>Public Leaderboard</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-cogaan-gold" />
          </h3>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Open the public leaderboard view for {event.name}.
          </p>
        </Link>
      </div>

      <FlushDatabaseModal
        isOpen={showFlushModal}
        eventId={event.id}
        eventName={event.name}
        onClose={() => setShowFlushModal(false)}
        onSuccess={fetchStats}
      />
    </div>
  );
}
