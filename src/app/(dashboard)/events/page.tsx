import { DispatchContentDirectory } from "@/components/dispatch/records/DispatchContentDirectory";
import { hiveHeaders } from "@/lib/hive/assets";

export default function EventsPage() {
  return (
    <DispatchContentDirectory
      type="event"
      title="Events"
      headerImage={hiveHeaders.events}
    />
  );
}
