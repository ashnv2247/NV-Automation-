import { CanonicalDetailPage } from "@/components/canonical/canonical-detail-page";

export default async function BusinessDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CanonicalDetailPage type="business" id={id} backHref="/businesses" backLabel="Businesses" />;
}
