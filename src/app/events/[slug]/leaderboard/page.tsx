import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { LeaderboardClient } from "./LeaderboardClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventLeaderboardPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) {
    notFound();
  }

  return <LeaderboardClient event={event} />;
}
