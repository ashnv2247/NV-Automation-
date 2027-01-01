import { DispatchContentDirectory, DISPATCH_HEADERS_BY_TYPE } from "@/components/dispatch/records/DispatchContentDirectory";

export default function BusinessesPage() {
  return (
    <DispatchContentDirectory
      type="business"
      title="Businesses"
      headerImage={DISPATCH_HEADERS_BY_TYPE.business}
    />
  );
}
