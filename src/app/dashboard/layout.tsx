import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { MobileNav } from "@/components/dashboard/MobileNav";
import { Toaster } from "@/components/ui/Toaster";

export const metadata = { title: "BetLedger — Dashboard" };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  let currentBankroll = 500;
  let startingBankroll = 500;
  let baseUnit = 15;

  try {
    const { data: settings } = await supabase.from("settings").select("key, value");
    if (settings) {
      const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
      currentBankroll = parseFloat(map.current_bankroll ?? "500");
      startingBankroll = parseFloat(map.starting_bankroll ?? "500");
      baseUnit = parseFloat(map.base_unit ?? "15");
    }
  } catch {}

  return (
    <div className="flex min-h-screen bg-bg-base">
      <Sidebar
        currentBankroll={currentBankroll}
        startingBankroll={startingBankroll}
        baseUnit={baseUnit}
      />
      <main className="flex-1 lg:ml-[220px] min-h-screen overflow-x-hidden pb-16 lg:pb-0">
        {children}
      </main>
      <MobileNav />
      <Toaster />
    </div>
  );
}
