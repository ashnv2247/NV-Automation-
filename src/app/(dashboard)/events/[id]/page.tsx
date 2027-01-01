import { CanonicalDetailPage } from "@/components/canonical/canonical-detail-page";

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CanonicalDetailPage type="event" id={id} backHref="/events" backLabel="Events" />;
}
