"use client";

import { useEffect, useState } from "react";
import { X, Upload, AlertCircle, Check, Lock, Calendar, MapPin, RefreshCw } from "lucide-react";
import { AdminEventSummary } from "@/types/database";
import { EventPoster } from "@/components/events/EventPoster";

const MAX_POSTER_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface EventFormModalProps {
  isOpen: boolean;
  event: AdminEventSummary | null; // null = Add, non-null = Edit
  onClose: () => void;
  onSaved: (saved: AdminEventSummary) => void;
}

export function EventFormModal({ isOpen, event, onClose, onSaved }: EventFormModalProps) {
  const isEdit = Boolean(event);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [volunteerPin, setVolunteerPin] = useState("");
  const [scoringOpen, setScoringOpen] = useState(true);
  const [resultsPublished, setResultsPublished] = useState(true);

  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setPosterFile(null);

    if (event) {
      setName(event.name || "");
      setDescription(event.description || "");
      setVenue(event.venue || "");
      setEventDate(event.event_date || "");
      setVolunteerPin(""); // Never pre-fill PIN or hash
      setScoringOpen(event.scoring_open);
      setResultsPublished(event.results_published);
      setPosterPreviewUrl(event.poster_url || null);
    } else {
      setName("");
      setDescription("");
      setVenue("");
      setEventDate("");
      setVolunteerPin("");
      setScoringOpen(true);
      setResultsPublished(true);
      setPosterPreviewUrl(null);
    }
  }, [isOpen, event]);

  useEffect(() => {
    return () => {
      if (posterPreviewUrl && posterPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(posterPreviewUrl);
      }
    };
  }, [posterPreviewUrl]);

  if (!isOpen) return null;

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setPosterFile(null);
      setPosterPreviewUrl(event?.poster_url || null);
      return;
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setError("Poster must be a JPG, PNG, or WebP image.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_POSTER_SIZE_BYTES) {
      setError("Poster file must be 2 MB or smaller.");
      e.target.value = "";
      return;
    }

    if (posterPreviewUrl && posterPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(posterPreviewUrl);
    }
    setPosterFile(file);
    setPosterPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setError("Event name is required.");
      return;
    }

    const cleanPin = volunteerPin.trim();
    if (cleanPin && !/^\d{4}$/.test(cleanPin)) {
      setError("Volunteer PIN must be exactly 4 digits (or leave blank).");
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("name", cleanName);
      formData.append("description", description.trim());
      formData.append("venue", venue.trim());
      formData.append("event_date", eventDate.trim());
      if (cleanPin) {
        formData.append("volunteer_pin", cleanPin);
      }
      formData.append("scoring_open", String(scoringOpen));
      formData.append("results_published", String(resultsPublished));
      if (posterFile) {
        formData.append("poster", posterFile);
      }

      const url = isEdit ? `/api/admin/events/${event!.id}` : "/api/admin/events";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${isEdit ? "update" : "create"} event`);
      }

      onSaved(data.data);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save event");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-arcade-surface border border-arcade-border rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl relative">
        <div className="p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-arcade-border">
            <div>
              <h2 className="text-lg font-bold text-white">
                {isEdit ? "Edit Event" : "Add New Event"}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isEdit
                  ? `Slug: /events/${event!.slug} (slug cannot be changed after creation)`
                  : "A unique URL slug will be generated automatically from the event name."}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-arcade-card"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Poster Preview & Upload */}
              <div className="md:col-span-5 space-y-3">
                <label className="block text-xs font-medium text-slate-300">
                  Event Poster <span className="text-slate-500 font-normal">(Optional)</span>
                </label>
                <div className="aspect-[3/4] w-full rounded-xl overflow-hidden border border-arcade-border bg-arcade-bg">
                  <EventPoster posterUrl={posterPreviewUrl} alt={name || "Event poster preview"} />
                </div>
                <label className="w-full py-2 px-3 bg-arcade-card hover:bg-arcade-border border border-arcade-border text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-cogaan-gold" />
                  <span>{posterFile ? "Change Selected Image" : isEdit && event?.poster_url ? "Replace Poster" : "Upload Poster"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                <p className="text-[11px] text-slate-500 font-mono text-center">
                  JPG, PNG, or WebP • Max 2 MB
                  {isEdit && !posterFile ? " • Empty keeps current poster" : ""}
                </p>
              </div>

              {/* Fields */}
              <div className="md:col-span-7 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Event Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Campus Hackathon"
                    className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Description <span className="text-slate-500 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short overview of the event"
                    className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-400" />
                      <span>Venue</span>
                    </label>
                    <input
                      type="text"
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-rose-400" />
                      <span>Date</span>
                    </label>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white focus:outline-none focus:border-cogaan-gold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-cogaan-gold" />
                      <span>Volunteer 4-Digit PIN</span>
                    </span>
                    {isEdit && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                          event?.has_volunteer_pin
                            ? "bg-emerald-950/70 text-emerald-300 border-emerald-800"
                            : "bg-slate-800 text-slate-400 border-slate-700"
                        }`}
                      >
                        {event?.has_volunteer_pin ? "PIN Set" : "Disabled"}
                      </span>
                    )}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="new-password"
                    value={volunteerPin}
                    onChange={(e) => setVolunteerPin(e.target.value.replace(/\D/g, ""))}
                    placeholder={
                      isEdit
                        ? "Leave blank to keep existing PIN"
                        : "Optional 4-digit PIN (blank disables login)"
                    }
                    className="w-full px-3 py-2 bg-arcade-card border border-arcade-border rounded-lg text-sm text-white font-mono tracking-widest focus:outline-none focus:border-cogaan-gold"
                  />
                </div>

                <div className="pt-2 space-y-2 border-t border-arcade-border/60">
                  <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scoringOpen}
                      onChange={(e) => setScoringOpen(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-700 bg-arcade-card text-cogaan-gold focus:ring-cogaan-gold"
                    />
                    <span>Scoring Open (allow volunteers to submit scores)</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resultsPublished}
                      onChange={(e) => setResultsPublished(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-700 bg-arcade-card text-cogaan-gold focus:ring-cogaan-gold"
                    />
                    <span>Results Published (visible on public leaderboard)</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-arcade-border">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 bg-arcade-card hover:bg-arcade-border text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !name.trim()}
                className="px-5 py-2.5 bg-cogaan-gold hover:bg-amber-400 disabled:opacity-50 text-black font-bold text-xs rounded-xl shadow-neon flex items-center gap-2 transition-all"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{isEdit ? "Save Changes" : "Create Event"}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
