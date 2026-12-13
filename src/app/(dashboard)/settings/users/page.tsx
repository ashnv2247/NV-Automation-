"use client";

import { useQuery } from "@tanstack/react-query";
import { ColDef } from "ag-grid-community";
import { OpsGrid } from "@/components/ui/ops-grid";

type Operator = { id: string; full_name: string; email: string; role_name: string; status: string };
const columns: ColDef<Operator>[] = [
  { field: "full_name", headerName: "Name", flex: 1.4, minWidth: 180 },
  { field: "email", headerName: "Email", flex: 2, minWidth: 220 },
  { field: "role_name", headerName: "Role", flex: 1, minWidth: 170, valueFormatter: p => String(p.value ?? "").replaceAll("_", " ") },
  { field: "status", headerName: "Status", flex: 0.8, minWidth: 130 }
];

export default function UsersSettingsPage() {
  const { data, isLoading, error } = useQuery<{ profiles: Operator[] }>({
    queryKey: ["ops-users"],
    queryFn: async () => {
      const response = await fetch("/api/ops/users", { cache: "no-store" });
      const body = await response.json();
      if (!body.success) throw new Error(body.error?.message ?? "Could not load operators.");
      return body.data;
    }
  });
  return <div className="space-y-4">
    <div><h1 className="text-2xl font-semibold tracking-tight">Users &amp; Permissions</h1><p className="text-sm text-muted-foreground">Human operator accounts authenticated with Supabase Auth.</p></div>
    {isLoading && <p className="text-sm text-muted-foreground">Loading operators…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
    <OpsGrid rows={data?.profiles ?? []} columns={columns} height={380} />
  </div>;
}
