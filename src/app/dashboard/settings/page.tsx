import { supabase } from "@/lib/supabase";
import { SettingsClient } from "@/components/settings/SettingsClient";

export default async function SettingsPage() {
  let settingsMap: Record<string, string> = {};

  try {
    const { data } = await supabase.from("settings").select("key, value");
    if (data) {
      const rows = data as Array<{ key: string; value: string }>;
      settingsMap = Object.fromEntries(rows.map((s) => [s.key, s.value]));
    }
  } catch {
    // use defaults
  }

  return <SettingsClient initialSettings={settingsMap} />;
}
