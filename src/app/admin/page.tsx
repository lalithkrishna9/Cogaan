"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Pencil,
  Trophy,
  Gamepad2,
  Settings,
  Calendar,
  MapPin,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  LogOut,
} from "lucide-react";
import { AdminEventSummary } from "@/types/database";
import { AdminAuthGuard } from "@/components/admin/AdminAuthGuard";
import { EventFormModal } from "@/components/admin/EventFormModal";
import { EventPoster } from "@/components/events/EventPoster";

function formatEventDate(dateStr: string | null): string {
  if (!dateStr) return "Date TBA";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function AdminEventsContent() {
  const [events, setEvents] = useState<AdminEventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AdminEventSummary | null>(null);

  useEffect(() => {
    fetchEvents();
  }, []);

  async function fetchEvents() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/events?_t=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load events");
      setEvents(data.data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load events");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenAdd() {
    setEditingEvent(null);
    setModalOpen(true);
  }

  function handleOpenEdit(ev: AdminEventSummary) {
    setEditingEvent(ev);
    setModalOpen(true);
  }

  function handleSaved() {
    fetchEvents();
  }

  async function handleSignOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    window.location.reload();
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-arcade-surface border border-arcade-border rounded-2xl crt-scanlines">
        <div>
          <span className="pixel-badge px-2.5 py-0.5 bg-rose-950/80 text-rose-400 border border-rose-800 text-xs inline-block mb-2">
            SITE ADMIN
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-wide">
            Manage Events
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Create events, upload posters, configure volunteer PINs, and open any event&apos;s dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2.5 bg-cogaan-gold hover:bg-amber-400 text-black font-bold text-sm rounded-xl shadow-neon flex items-center gap-2 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add Event</span>
          </button>

          <button
            onClick={fetchEvents}
            title="Refresh events"
            className="p-2.5 bg-arcade-card hover:bg-arcade-border text-slate-300 rounded-xl border border-arcade-border transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={handleSignOut}
            title="Sign out"
            className="px-3 py-2.5 bg-arcade-card hover:bg-arcade-border text-slate-300 rounded-xl border border-arcade-border text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-slate-500 bg-arcade-surface border border-arcade-border rounded-2xl">
          Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="p-12 text-center bg-arcade-surface border border-arcade-border rounded-2xl space-y-4">
          <p className="text-base font-bold text-white">No events yet</p>
          <p className="text-xs text-slate-400">
            Create your first event to start adding participants, games, and scores.
          </p>
          <button
            onClick={handleOpenAdd}
            className="px-5 py-2.5 bg-cogaan-gold hover:bg-amber-400 text-black font-bold text-xs rounded-xl shadow-neon inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Add Event</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="bg-arcade-surface border border-arcade-border rounded-2xl overflow-hidden flex flex-col shadow-lg"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-arcade-bg relative">
                <EventPoster posterUrl={ev.poster_url} alt={ev.name} />
              </div>

              <div className="p-5 flex-1 flex flex-col gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-bold text-white leading-snug">{ev.name}</h2>
                    <button
                      onClick={() => handleOpenEdit(ev)}
                      className="px-2.5 py-1.5 bg-arcade-card hover:bg-arcade-border border border-arcade-border text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Pencil className="w-3 h-3 text-cogaan-gold" />
                      <span>Edit</span>
                    </button>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500">/events/{ev.slug}</p>
                  {ev.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">{ev.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-arcade-card border border-arcade-border text-slate-300 inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-rose-400" />
                    {formatEventDate(ev.event_date)}
                  </span>
                  {ev.venue && (
                    <span className="px-2 py-0.5 rounded bg-arcade-card border border-arcade-border text-slate-300 inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-amber-400" />
                      {ev.venue}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                      ev.has_volunteer_pin
                        ? "bg-emerald-950/60 border-emerald-800 text-emerald-300"
                        : "bg-slate-800 border-slate-700 text-slate-400"
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    {ev.has_volunteer_pin ? "PIN Set" : "Volunteer Off"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                      ev.results_published
                        ? "bg-cyan-950/60 border-cyan-800 text-cyan-300"
                        : "bg-amber-950/60 border-amber-800 text-amber-300"
                    }`}
                  >
                    {ev.results_published ? (
                      <>
                        <Eye className="w-3 h-3" /> Published
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" /> Hidden
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-auto pt-3 border-t border-arcade-border/60 grid grid-cols-3 gap-2">
                  <Link
                    href={`/events/${ev.slug}/admin`}
                    className="py-2 px-2 bg-cogaan-gold/15 hover:bg-cogaan-gold/25 border border-cogaan-gold/40 text-cogaan-gold rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Manage</span>
                  </Link>
                  <Link
                    href={`/events/${ev.slug}/leaderboard`}
                    className="py-2 px-2 bg-arcade-card hover:bg-arcade-border border border-arcade-border text-slate-200 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                  >
                    <Trophy className="w-3.5 h-3.5 text-cogaan-gold" />
                    <span>Board</span>
                  </Link>
                  <Link
                    href={`/events/${ev.slug}/volunteer`}
                    className="py-2 px-2 bg-arcade-card hover:bg-arcade-border border border-arcade-border text-slate-200 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                  >
                    <Gamepad2 className="w-3.5 h-3.5 text-neon-cyan" />
                    <span>Score</span>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <EventFormModal
        isOpen={modalOpen}
        event={editingEvent}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}

export default function AdminEventsPage() {
  return (
    <AdminAuthGuard>
      <AdminEventsContent />
    </AdminAuthGuard>
  );
}
