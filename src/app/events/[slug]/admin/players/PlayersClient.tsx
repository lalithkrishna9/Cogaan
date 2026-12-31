"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  UserPlus,
  Search,
  ArrowLeft,
  Check,
  AlertCircle,
  FileSpreadsheet,
  Upload,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { EventParticipant, PublicEvent } from "@/types/database";
import { normalizeRollNumber } from "@/lib/utils";
import { FlushDatabaseModal } from "@/components/admin/FlushDatabaseModal";

interface ImportSummary {
  totalRows: number;
  added: number;
  reused: number;
  filledEmpty: number;
  alreadyActive: number;
  deactivated: Array<{ row: number; roll: string; name: string }>;
  differences: Array<{ row: number; roll: string; field: string; existing: string; incoming: string }>;
  errors: Array<{ row: number; roll: string; message: string }>;
}

export function PlayersClient({ event }: { event: PublicEvent }) {
  const [players, setPlayers] = useState<EventParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showFlushModal, setShowFlushModal] = useState(false);

  // Import state
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  // Form State
  const [fullName, setFullName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [emailUsername, setEmailUsername] = useState("");
  const [emailDomain, setEmailDomain] = useState("@gmail.com");
  const [mobile, setMobile] = useState("");
  const [source, setSource] = useState("");

  const eid = encodeURIComponent(event.id);

  useEffect(() => {
    fetchPlayers();
  }, [event.id]);

  async function fetchPlayers() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/players?eventId=${eid}&_t=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setPlayers(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const sanitizedUsername = emailUsername.trim().replace(/@.*/, "").trim();
    let finalEmail = "";

    if (sanitizedUsername) {
      if (!emailDomain) {
        setError("Please select a valid email domain for the entered username.");
        return;
      }
      finalEmail = `${sanitizedUsername}${emailDomain}`.toLowerCase();
    } else if (emailUsername.trim() && !sanitizedUsername) {
      setError("Please enter a valid email username before the domain.");
      return;
    }

    const trimmedMobile = mobile.trim();

    if (!finalEmail && !trimmedMobile) {
      setError("At least one contact method (email or phone number) must be provided.");
      return;
    }

    if (trimmedMobile) {
      const mobileRegex = /^[0-9+\s\-()]{7,15}$/;
      if (!mobileRegex.test(trimmedMobile)) {
        setError("Invalid mobile phone number format.");
        return;
      }
    }

    setFormSubmitting(true);

    try {
      const res = await fetch("/api/admin/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_id: event.id,
          full_name: fullName,
          university_roll_number: rollNumber,
          university_email: finalEmail,
          mobile_number: trimmedMobile,
          discovery_source: source,
          is_active: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to register player");
      }

      setSuccess(`Player ${data.data.full_name} (${data.data.university_roll_number}) added to ${event.name}!`);
      setFullName("");
      setRollNumber("");
      setEmailUsername("");
      setEmailDomain("@gmail.com");
      setMobile("");
      setSource("");
      fetchPlayers();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleImportExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setImportError(null);
    setImportSummary(null);
    setImporting(true);

    try {
      const formData = new FormData();
      formData.append("event_id", event.id);
      formData.append("file", file);

      const res = await fetch("/api/admin/players/import", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to import Excel file");
      }

      setImportSummary(data.summary);
      fetchPlayers();
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : "Excel import failed");
    } finally {
      setImporting(false);
    }
  }

  async function toggleStatus(player: EventParticipant) {
    try {
      const res = await fetch(`/api/admin/players/${player.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_id: event.id, is_active: !player.is_active }),
      });
      if (res.ok) {
        fetchPlayers();
      }
    } catch (e) {
      console.error(e);
    }
  }

  const filteredPlayers = players.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.full_name.toLowerCase().includes(q) ||
      p.university_roll_number.toLowerCase().includes(q) ||
      (p.university_email && p.university_email.toLowerCase().includes(q)) ||
      (p.mobile_number && p.mobile_number.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href={`/events/${event.slug}/admin`}
            className="inline-flex items-center gap-1.5 text-xs text-cogaan-gold hover:underline font-mono mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {event.name} Dashboard
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-3">
            <Users className="w-7 h-7 text-cogaan-gold" />
            <span>Participants — {event.name}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Existing roll numbers are reused across events without duplicates.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <label className="px-4 py-2 bg-cogaan-gold hover:bg-amber-400 text-black rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors shadow-neon">
            <Upload className="w-4 h-4" />
            <span>{importing ? "Importing..." : "Import Excel (.xlsx)"}</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleImportExcel}
              disabled={importing}
              className="hidden"
            />
          </label>

          <a
            href={`/api/admin/exports/players?eventId=${eid}`}
            className="px-4 py-2 bg-arcade-surface hover:bg-arcade-card border border-arcade-border text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Export Roster XLSX</span>
          </a>

          <button
            onClick={() => setShowFlushModal(true)}
            className="px-4 py-2 bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors"
          >
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span>Flush Event</span>
          </button>
        </div>
      </div>

      {/* Excel Import Feedback */}
      {importError && (
        <div className="p-4 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-300 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{importError}</span>
        </div>
      )}

      {importSummary && (
        <div className="p-5 rounded-2xl bg-arcade-surface border border-arcade-border space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Excel Import Summary</h3>
            <button
              onClick={() => setImportSummary(null)}
              className="text-slate-400 hover:text-white underline text-[11px]"
            >
              Dismiss
            </button>
          </div>
          <div className="flex flex-wrap gap-2 font-mono">
            <span className="px-2.5 py-1 rounded bg-slate-800 text-slate-200">
              Rows: {importSummary.totalRows}
            </span>
            <span className="px-2.5 py-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
              Added: {importSummary.added}
            </span>
            <span className="px-2.5 py-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
              Reused: {importSummary.reused}
            </span>
            <span className="px-2.5 py-1 rounded bg-slate-800 text-slate-300">
              Already Active: {importSummary.alreadyActive}
            </span>
            {importSummary.filledEmpty > 0 && (
              <span className="px-2.5 py-1 rounded bg-indigo-950 text-indigo-300 border border-indigo-800">
                Filled Empty Fields: {importSummary.filledEmpty}
              </span>
            )}
          </div>

          {importSummary.deactivated.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                Deactivated in this event (not reactivated automatically):
              </p>
              <ul className="list-disc list-inside text-[11px] font-mono">
                {importSummary.deactivated.map((d) => (
                  <li key={`${d.row}-${d.roll}`}>
                    Row {d.row}: {d.roll} — {d.name}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {importSummary.differences.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-200 space-y-1">
              <p className="font-bold">Existing values differed (kept existing, not overwritten):</p>
              <ul className="list-disc list-inside text-[11px] font-mono max-h-40 overflow-y-auto">
                {importSummary.differences.map((diff, idx) => (
                  <li key={idx}>
                    Row {diff.row} ({diff.roll}) {diff.field}: kept &quot;{diff.existing}&quot;, file had &quot;{diff.incoming}&quot;
                  </li>
                ))}
              </ul>
            </div>
          )}

          {importSummary.errors.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/60 text-rose-200 space-y-1">
              <p className="font-bold">Rows with errors ({importSummary.errors.length}):</p>
              <ul className="list-disc list-inside text-[11px] font-mono max-h-40 overflow-y-auto">
                {importSummary.errors.map((err, idx) => (
                  <li key={idx}>
                    Row {err.row} ({err.roll}): {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 bg-arcade-surface border border-arcade-border rounded-2xl p-6 relative overflow-hidden crt-scanlines">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-arcade-border/50">
            <UserPlus className="w-5 h-5 text-cogaan-gold" />
            <h2 className="text-base font-bold text-white">Add Participant</h2>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-950/70 border border-emerald-800 text-emerald-300 text-xs flex items-start gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Full Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Rahul Kumar"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                University Roll Number <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g., 2026CSE001"
                value={rollNumber}
                onChange={(e) => setRollNumber(normalizeRollNumber(e.target.value))}
                className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white font-mono uppercase focus:outline-none focus:border-cogaan-gold"
              />
            </div>

            <div className="pt-2 pb-1 border-t border-arcade-border/50">
              <span className="text-[11px] font-mono uppercase text-cogaan-gold font-bold tracking-wider">
                Contact Details (Provide Email or Phone)
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Email Address <span className="text-slate-500 font-normal">(Optional if phone provided)</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="username"
                  value={emailUsername}
                  onChange={(e) => setEmailUsername(e.target.value.replace(/@.*/, ""))}
                  className="flex-1 px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold font-mono"
                />
                <select
                  value={emailDomain}
                  onChange={(e) => setEmailDomain(e.target.value)}
                  className="px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-slate-200 focus:outline-none focus:border-cogaan-gold font-mono"
                >
                  <option value="@gmail.com">@gmail.com</option>
                  <option value="@student.gitam.edu">@student.gitam.edu</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Mobile Number <span className="text-slate-500 font-normal">(Optional if email provided)</span>
              </label>
              <input
                type="tel"
                placeholder="e.g., 9876543210"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Discovery Source <span className="text-slate-500 font-normal">(Optional)</span>
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold"
              >
                <option value="">Not specified</option>
                <option value="Instagram">Instagram</option>
                <option value="Posters">Posters</option>
                <option value="Friends">Friends</option>
                <option value="WhatsApp group">WhatsApp group</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={formSubmitting}
              className="w-full py-2.5 px-4 bg-cogaan-gold hover:bg-amber-400 text-black font-bold text-sm rounded-xl transition-all shadow-neon disabled:opacity-50"
            >
              {formSubmitting ? "Adding..." : "Add Participant"}
            </button>
          </form>

          <p className="text-[11px] text-slate-500 mt-4 pt-3 border-t border-arcade-border/40 font-mono">
            Excel import columns: Roll Number, Full Name, Email, Phone, Discovery Source (optional).
          </p>
        </div>

        <div className="lg:col-span-2 bg-arcade-surface border border-arcade-border rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-bold text-white">Registered Participants</h2>
              <p className="text-xs text-slate-400">Total: {players.length} participants</p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search name, roll no..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-arcade-card border border-arcade-border rounded-lg text-xs text-white focus:outline-none focus:border-cogaan-gold"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-arcade-card/60 text-slate-400 border-b border-arcade-border">
                <tr>
                  <th className="p-3 font-mono">Roll Number</th>
                  <th className="p-3">Full Name</th>
                  <th className="p-3 hidden md:table-cell">Contact</th>
                  <th className="p-3 hidden lg:table-cell">Discovery</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-arcade-border/40">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      Loading participants...
                    </td>
                  </tr>
                ) : filteredPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No matching participants found.
                    </td>
                  </tr>
                ) : (
                  filteredPlayers.map((player) => (
                    <tr key={player.id} className="hover:bg-arcade-card/30 transition-colors">
                      <td className="p-3 font-mono font-bold text-cogaan-gold">
                        {player.university_roll_number}
                      </td>
                      <td className="p-3 font-medium text-white">{player.full_name}</td>
                      <td className="p-3 hidden md:table-cell text-slate-400">
                        <div>{player.university_email || <span className="text-slate-600 italic">No email</span>}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {player.mobile_number || <span className="text-slate-600 italic">No phone</span>}
                        </div>
                      </td>
                      <td className="p-3 hidden lg:table-cell text-slate-400">
                        {player.discovery_source || "—"}
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            player.is_active
                              ? "bg-emerald-950/80 text-emerald-300 border border-emerald-800"
                              : "bg-rose-950/80 text-rose-300 border border-rose-800"
                          }`}
                        >
                          {player.is_active ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => toggleStatus(player)}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                            player.is_active
                              ? "bg-rose-950/50 hover:bg-rose-900 text-rose-300 border border-rose-800/60"
                              : "bg-emerald-950/50 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60"
                          }`}
                        >
                          {player.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <FlushDatabaseModal
        isOpen={showFlushModal}
        eventId={event.id}
        eventName={event.name}
        onClose={() => setShowFlushModal(false)}
        onSuccess={fetchPlayers}
      />
    </div>
  );
}
