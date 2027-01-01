import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { AppError } from "@/lib/errors";

export async function getSupabaseUserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new AppError("SUPABASE_NOT_CONFIGURED", "Supabase user access is not configured.", 500);
  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() { return jar.getAll(); },
      setAll(values) {
        try { values.forEach(({ name, value, options }) => jar.set(name, value, options)); }
        catch { /* Server Components cannot set cookies; route handlers can. */ }
      }
    }
  });
}

export async function getSocialMediaUserClient() {
  const client = await getSupabaseUserClient();
  return client.schema("social_media");
}
