import { notFound } from "next/navigation";
import { DataStore } from "@/services/data-store";
import { AdminAuthGuard } from "@/components/admin/AdminAuthGuard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EventAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { slug: string };
}) {
  const event = await DataStore.getEventBySlug(params.slug);
  if (!event) {
    notFound();
  }

  return <AdminAuthGuard eventName={event.name}>{children}</AdminAuthGuard>;
}
