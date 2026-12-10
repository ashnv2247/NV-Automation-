"use client";

import { useQuery } from "@tanstack/react-query";
import { StatusBadge } from "@/components/ui/status-badge";

export default function UsersSettingsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["ops-session"],
    queryFn: async () => {
      const res = await fetch("/api/ops/session");
      const json = await res.json();
      return json.data as {
        profiles: Array<{ id: string; full_name: string; email: string; role_name: string; status: string }>;
      };
    }
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users &amp; Permissions</h1>
        <p className="text-sm text-muted-foreground">
          Human operator accounts authenticated via Supabase Auth with role-based permissions.
        </p>
      </div>

      <div className="rounded-lg border bg-card overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading operators...</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data?.profiles.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium">{p.full_name}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{p.email}</td>
                  <td className="px-4 py-3 text-xs capitalize">{p.role_name.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
