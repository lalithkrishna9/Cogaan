import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { GamesClient } from "./GamesClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventAdminGamesPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) notFound();

  return <GamesClient event={event} />;
}
