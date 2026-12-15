// Mise en page de toutes les pages « membres » : (app) est un groupe de routes,
// les parenthèses n'apparaissent pas dans l'URL.
import { requireProfile } from "@/lib/auth";
import { countIncomingRequests } from "@/lib/friends/queries";
import { BottomNav } from "@/components/layout/bottom-nav";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { OfflineBanner } from "@/components/feedback/offline-banner";
import { AccentStyle } from "@/components/layout/accent-style";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile(); // redirige vers /login ou /onboarding si besoin
  const friendRequests = await countIncomingRequests(profile.id);

  return (
    <div className="pt-safe flex flex-1 flex-col">
      <AccentStyle accent={profile.accent} />
      <OfflineBanner />
      {/* pb-32 : espace pour ne pas cacher le contenu sous la barre du bas */}
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-32">{children}</main>
      <div className="fixed inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom)-0.5rem)+4.25rem)] z-30 mx-auto max-w-lg">
        <InstallPrompt />
      </div>
      <BottomNav friendRequests={friendRequests} />
    </div>
  );
}
