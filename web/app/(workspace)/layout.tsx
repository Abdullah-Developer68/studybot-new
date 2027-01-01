import { Suspense } from "react";
import { CreateSkillDialogHost } from "@/components/chat/composer/create-skill-dialog";
import { SessionSync } from "@/components/global/session-sync";
import { AppSidebar } from "@/components/sidebar/app-sidebar";
import { requireSession } from "@/lib/auth-server";
import { getUserPlan } from "@/lib/plans";

// Shared shell for every app screen: the sidebar stays mounted while pages swap
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <Suspense>
        <SessionGate />
      </Suspense>
      <AppSidebar />

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card sm:my-2 sm:mr-2 sm:rounded-lg sm:border sm:border-border">
        {children}
      </main>
      <CreateSkillDialogHost />
    </div>
  );
}

// Sends signed-out visitors to /sign-in. The shell holds no private data,
// so it can show while this checks the session.
async function SessionGate() {
  const { user } = await requireSession();
  const { tier } = await getUserPlan(user.id);
  return <SessionSync name={user.name} email={user.email} plan={tier} />;
}
