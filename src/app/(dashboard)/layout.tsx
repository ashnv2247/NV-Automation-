import { AppShell } from "@/components/layout/app-shell";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { redirect } from "next/navigation";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  try { await getActiveHumanOperator(); }
  catch { redirect("/login"); }
  return <AppShell>{children}</AppShell>;
}
