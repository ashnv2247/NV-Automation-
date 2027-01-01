import { DispatchContentDirectory, DISPATCH_HEADERS_BY_TYPE } from "@/components/dispatch/records/DispatchContentDirectory";

export default function OffersPage() {
  return (
    <DispatchContentDirectory
      type="offer"
      title="Offers"
      headerImage={DISPATCH_HEADERS_BY_TYPE.offer}
    />
  );
}
