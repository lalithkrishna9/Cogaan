import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { VolunteerClient } from "./VolunteerClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventVolunteerPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) {
    notFound();
  }

  const adminMeta = await DataStore.getAdminEventById(event.id);

  return (
    <VolunteerClient
      event={event}
      hasVolunteerPin={Boolean(adminMeta?.has_volunteer_pin)}
    />
  );
}
