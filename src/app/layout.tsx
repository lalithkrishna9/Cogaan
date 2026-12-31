import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";

export const metadata: Metadata = {
  title: "COGAAN | Events & Leaderboards",
  description:
    "Official event record, scoring terminal, and leaderboard platform for COGAAN (Coding, Gaming & Animation Club) at GITAM University, Hyderabad.",
  icons: {
    icon: "/brand/cogaan-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-arcade-bg text-slate-100 min-h-screen flex flex-col antialiased selection:bg-cogaan-gold selection:text-black">
        <Navbar />
        <main className="flex-1 flex flex-col">{children}</main>
        <footer className="border-t border-arcade-border/40 py-6 text-center text-xs text-slate-500 bg-arcade-bg">
          <p>
            COGAAN &mdash; Coding &bull; Gaming &bull; Animation Club &middot;
            GITAM University, Hyderabad
          </p>
        </footer>
      </body>
    </html>
  );
}
