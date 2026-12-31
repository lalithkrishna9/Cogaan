import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { PlayersClient } from "./PlayersClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventAdminPlayersPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) notFound();

  return <PlayersClient event={event} />;
}
