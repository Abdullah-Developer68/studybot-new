import { Suspense } from "react";
import { CreateSkillDialogHost } from "@/components/chat/composer/create-skill-dialog";
import { WorkspaceHydrator } from "@/components/global/workspace-hydrator";
import { AppSidebar } from "@/components/sidebar/app-sidebar";

// Shared shell for every app screen: the sidebar stays mounted while pages swap
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <WorkspaceHydrator />
      <Suspense
        fallback={<div className="hidden w-[272px] shrink-0 lg:block" />}
      >
        <AppSidebar />
      </Suspense>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card sm:my-2 sm:mr-2 sm:rounded-lg sm:border sm:border-border">
        {children}
      </main>
      <CreateSkillDialogHost />
    </div>
  );
}
