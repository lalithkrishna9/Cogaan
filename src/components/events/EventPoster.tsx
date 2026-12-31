import { ImageIcon } from "lucide-react";

interface EventPosterProps {
  posterUrl?: string | null;
  alt: string;
  className?: string;
}

export function EventPoster({ posterUrl, alt, className = "" }: EventPosterProps) {
  if (posterUrl) {
    return (
      <img
        src={posterUrl}
        alt={alt}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-arcade-card via-arcade-surface to-arcade-bg text-slate-500 border border-arcade-border/40 ${className}`}
    >
      <div className="w-12 h-12 rounded-xl bg-cogaan-gold/10 border border-cogaan-gold/30 flex items-center justify-center mb-2">
        <ImageIcon className="w-6 h-6 text-cogaan-gold/70" />
      </div>
      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
        No Poster
      </span>
    </div>
  );
}
