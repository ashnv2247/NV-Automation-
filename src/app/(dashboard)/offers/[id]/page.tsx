import { ContentDetailPage } from "@/components/content/content-detail-page";

export default async function OfferDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ContentDetailPage id={id} backHref="/offers" backLabel="Offers" />;
}
