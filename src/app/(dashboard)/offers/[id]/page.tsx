import { CanonicalDetailPage } from "@/components/canonical/canonical-detail-page";

export default async function OfferDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CanonicalDetailPage type="offer" id={id} backHref="/offers" backLabel="Offers" />;
}
