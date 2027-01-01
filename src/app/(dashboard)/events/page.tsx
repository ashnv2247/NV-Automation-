import { DispatchContentDirectory, DISPATCH_HEADERS_BY_TYPE } from "@/components/dispatch/records/DispatchContentDirectory";

export default function EventsPage() {
  return (
    <DispatchContentDirectory
      type="event"
      title="Events"
      headerImage={DISPATCH_HEADERS_BY_TYPE.event}
    />
  );
}
