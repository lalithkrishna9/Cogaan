import Link from "next/link";
import Image from "next/image";
import {
  Calendar,
  ArrowRight,
  ShieldAlert,
  Code2,
  Gamepad2,
  Clapperboard,
  Trophy,
} from "lucide-react";
import { DataStore } from "@/services/data-store";
import { PublicEvent } from "@/types/database";
import { EventPoster } from "@/components/events/EventPoster";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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

export default async function HomePage() {
  let events: PublicEvent[] = [];
  let loadError: string | null = null;

  try {
    events = await DataStore.getEvents();
  } catch (err: unknown) {
    loadError = err instanceof Error ? err.message : "Unable to load events.";
  }

  return (
    <div className="flex-1 flex flex-col">
      <section className="relative overflow-hidden py-10 lg:py-16">
        <div className="absolute top-1/4 left-1/4 w-[420px] h-[420px] bg-cogaan-gold/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start relative z-10">
          {/* One Side: COGAAN Club Info */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 sm:p-8 bg-arcade-surface border border-arcade-border rounded-2xl crt-scanlines space-y-6">
              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-2xl overflow-hidden bg-black border border-cogaan-gold/40 p-1.5 shadow-neon flex items-center justify-center">
                  <Image
                    src="/brand/cogaan-logo.png"
                    alt="COGAAN — Coding, Gaming & Animation Club logo"
                    width={96}
                    height={96}
                    className="object-contain"
                    priority
                  />
                </div>
                <div className="space-y-2 min-w-0">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-arcade-card border border-cogaan-gold/40 text-[11px]">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span className="font-bold text-cogaan-gold tracking-wide font-mono uppercase truncate">
                      GITAM University &middot; Hyderabad
                    </span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-none">
                    COGAAN <span className="text-cogaan-gold">Events</span>
                  </h1>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm text-slate-300 leading-relaxed">
                  <span className="font-semibold text-white">COGAAN</span> is the{" "}
                  <span className="font-semibold text-cogaan-gold">
                    Coding, Gaming &amp; Animation
                  </span>{" "}
                  club at GITAM University, Hyderabad. We host competitive gaming
                  tournaments, technical games, and interactive campus events.
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  This hub records every club event, tracks volunteer-verified scores,
                  and publishes official leaderboards so participants can follow standings
                  and past results in one place.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="px-3 py-2.5 rounded-xl bg-arcade-card border border-arcade-border flex flex-col items-center gap-1.5 text-center">
                  <Code2 className="w-4 h-4 text-cogaan-gold" />
                  <span className="text-[11px] font-bold tracking-wide text-slate-200 uppercase">
                    Coding
                  </span>
                </div>
                <div className="px-3 py-2.5 rounded-xl bg-arcade-card border border-arcade-border flex flex-col items-center gap-1.5 text-center">
                  <Gamepad2 className="w-4 h-4 text-cogaan-gold" />
                  <span className="text-[11px] font-bold tracking-wide text-slate-200 uppercase">
                    Gaming
                  </span>
                </div>
                <div className="px-3 py-2.5 rounded-xl bg-arcade-card border border-arcade-border flex flex-col items-center gap-1.5 text-center">
                  <Clapperboard className="w-4 h-4 text-cogaan-gold" />
                  <span className="text-[11px] font-bold tracking-wide text-slate-200 uppercase">
                    Animation
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-arcade-border/60 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                  <Trophy className="w-3.5 h-3.5 text-cogaan-gold/80" />
                  Event Archive &amp; Leaderboards
                </span>
                <Link
                  href="/admin"
                  className="px-4 py-2 bg-arcade-card hover:bg-arcade-border border border-arcade-border text-slate-200 font-semibold text-xs rounded-xl flex items-center gap-2 transition-all"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                  <span>Admin Portal</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Other Side: Event Cards (Poster, Name, Date) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-white tracking-wide">
                Events
              </h2>
              <span className="text-xs text-slate-400 font-mono">
                {events.length} {events.length === 1 ? "event" : "events"}
              </span>
            </div>

            {loadError ? (
              <div className="p-6 bg-arcade-surface border border-rose-800/60 rounded-2xl text-xs text-rose-300">
                {loadError}
              </div>
            ) : events.length === 0 ? (
              <div className="p-10 bg-arcade-surface border border-arcade-border rounded-2xl text-center space-y-2">
                <p className="text-sm font-semibold text-slate-200">No events yet</p>
                <p className="text-xs text-slate-500">
                  Events created in the admin portal will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {events.map((event) => (
                  <Link
                    key={event.id}
                    href={`/events/${event.slug}/leaderboard`}
                    className="group bg-arcade-surface border border-arcade-border hover:border-cogaan-gold/60 rounded-2xl overflow-hidden transition-all flex flex-col shadow-lg"
                  >
                    <div className="aspect-[4/5] w-full overflow-hidden bg-arcade-bg">
                      <EventPoster
                        posterUrl={event.poster_url}
                        alt={event.name}
                        className="group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4 flex flex-col gap-2">
                      <h3 className="text-base font-bold text-white group-hover:text-cogaan-gold transition-colors line-clamp-2">
                        {event.name}
                      </h3>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Calendar className="w-3.5 h-3.5 text-cogaan-gold/80" />
                          {formatEventDate(event.event_date)}
                        </span>
                        <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cogaan-gold transition-colors" />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
