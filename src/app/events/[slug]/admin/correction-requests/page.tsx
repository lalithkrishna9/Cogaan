import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { CorrectionsClient } from "./CorrectionsClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventAdminCorrectionsPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) notFound();

  return <CorrectionsClient event={event} />;
}
