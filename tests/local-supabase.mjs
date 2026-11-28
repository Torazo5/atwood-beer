// Connects tests to the LOCAL Supabase stack (`npx supabase start`), never to prod.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

let env;
try {
  env = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
} catch {
  throw new Error("Local Supabase isn't running. Start it with: npx supabase start");
}
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(env.API_URL)) throw new Error(`Refusing to test against ${env.API_URL}`);

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const url = env.API_URL;
export const anonKey = env.PUBLISHABLE_KEY ?? env.ANON_KEY;
export const admin = createClient(url, env.SECRET_KEY ?? env.SERVICE_ROLE_KEY, options);
export const anon = () => createClient(url, anonKey, options);
export async function total() {
  const { data, error } = await admin.from("beer_counter").select("total").eq("id", 1).single();
  if (error) throw error;
  return Number(data.total);
}
