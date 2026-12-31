"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Home, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./ThemeToggle";

export function Navbar() {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "Events", icon: Home },
    { href: "/admin", label: "Admin", icon: ShieldAlert },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-arcade-border/60 bg-arcade-bg/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-black border border-cogaan-gold/40 flex items-center justify-center p-0.5 shadow-neon">
            <Image
              src="/brand/cogaan-logo.png"
              alt="COGAAN Logo"
              width={38}
              height={38}
              className="object-contain"
              priority
            />
          </div>
          <div className="leading-tight">
            <span className="block font-black text-lg tracking-wider text-white group-hover:text-cogaan-gold transition-colors">
              COGAAN <span className="text-cogaan-gold">EVENTS</span>
            </span>
            <span className="hidden sm:block text-[10px] font-mono uppercase tracking-widest text-slate-400">
              GITAM Hyderabad
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <nav className="flex items-center gap-1 sm:gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150",
                    isActive
                      ? "bg-cogaan-gold/15 text-cogaan-gold border border-cogaan-gold/40 shadow-neon"
                      : "text-slate-300 hover:text-white hover:bg-arcade-surface border border-transparent"
                  )}
                >
                  <Icon className={cn("w-4 h-4", isActive ? "text-cogaan-gold" : "text-slate-400")} />
                  <span className="hidden sm:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
