import { DispatchContentDirectory } from "@/components/dispatch/records/DispatchContentDirectory";
import { hiveHeaders } from "@/lib/hive/assets";

export default function OffersPage() {
  return (
    <DispatchContentDirectory
      type="offer"
      title="Offers"
      headerImage={hiveHeaders.offers}
    />
  );
}
