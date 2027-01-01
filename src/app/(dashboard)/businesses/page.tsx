import { DispatchContentDirectory } from "@/components/dispatch/records/DispatchContentDirectory";
import { hiveHeaders } from "@/lib/hive/assets";

export default function BusinessesPage() {
  return (
    <DispatchContentDirectory
      type="business"
      title="Businesses"
      headerImage={hiveHeaders.businesses}
    />
  );
}
