import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { VolunteerActivityClient } from "./VolunteerActivityClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventVolunteerActivityPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) notFound();

  return <VolunteerActivityClient event={event} />;
}
