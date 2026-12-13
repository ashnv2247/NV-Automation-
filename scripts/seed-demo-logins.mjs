import { randomBytes } from "node:crypto";
import { URL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !serviceKey || !publicKey) throw new Error("Supabase environment is incomplete.");
if (new URL(url).hostname !== "ycufxocevruavnwxfzvy.supabase.co") {
  throw new Error("Refusing to seed an unexpected Supabase project.");
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const demos = [
  { email: "nv-admin-demo@example.com", name: "Demo Administrator", role: "super_admin" },
  { email: "nv-operations-demo@example.com", name: "Demo Operations Manager", role: "operations_manager" },
  { email: "nv-viewer-demo@example.com", name: "Demo Viewer", role: "viewer" }
];
const { data: roles, error: rolesError } = await admin.from("roles").select("id,name").in("name", demos.map(demo => demo.role));
if (rolesError) throw rolesError;
const roleIds = new Map(roles.map(role => [role.name, role.id]));
if (roleIds.size !== demos.length) throw new Error("Required operator roles are missing.");

for (const demo of demos) {
  const { data: existing, error: existingError } = await admin.from("profiles").select("id").eq("email", demo.email).maybeSingle();
  if (existingError) throw existingError;
  if (existing) { process.stdout.write(`${demo.email}: already exists; password unchanged\n`); continue; }

  const password = `${randomBytes(27).toString("base64url")}Aa1!`;
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: demo.email, password, email_confirm: true,
    user_metadata: { display_name: demo.name, demo_account: true }
  });
  if (authError || !created.user) throw authError ?? new Error(`Could not create ${demo.email}`);

  const { error: profileError } = await admin.from("profiles").insert({
    auth_user_id: created.user.id, full_name: demo.name, email: demo.email,
    role_id: roleIds.get(demo.role), status: "active"
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw profileError;
  }

  const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error: signInError } = await client.auth.signInWithPassword({ email: demo.email, password });
  if (signInError || session.user?.id !== created.user.id) throw signInError ?? new Error(`Sign-in failed for ${demo.email}`);
  await client.auth.signOut();
  process.stdout.write(`${JSON.stringify({ email: demo.email, role: demo.role, password })}\n`);
}
