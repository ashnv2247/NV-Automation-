import { ContentDetailPage } from "@/components/content/content-detail-page";

export default async function BusinessDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ContentDetailPage id={id} backHref="/businesses" backLabel="Business Profiles" />;
}
