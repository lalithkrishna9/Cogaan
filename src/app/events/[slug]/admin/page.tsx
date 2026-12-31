import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { AdminDashboardClient } from "./AdminDashboardClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventAdminDashboardPage({
  params,
}: {
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) notFound();

  return <AdminDashboardClient event={event} />;
}
