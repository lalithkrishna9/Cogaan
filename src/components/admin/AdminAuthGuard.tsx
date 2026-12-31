"use client";

import { useEffect, useState } from "react";
import { PinGate } from "@/components/auth/PinGate";

interface AdminAuthGuardProps {
  children: React.ReactNode;
  eventName?: string;
}

export function AdminAuthGuard({ children, eventName }: AdminAuthGuardProps) {
  const [checked, setChecked] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setVerified(Boolean(data?.authenticated && data?.session?.role === "admin"));
        setChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setVerified(false);
        setChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!checked) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-8 text-xs text-slate-400 font-mono">
        Checking session...
      </div>
    );
  }

  if (!verified) {
    return (
      <PinGate
        role="admin"
        eventName={eventName}
        onSuccess={() => setVerified(true)}
      />
    );
  }

  return <>{children}</>;
}
