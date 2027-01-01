"use client";

import { LogOutIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { useUserActions } from "@/zustand/stores/user-store";

// Opens from the account button in the sidebar, passed in as children
export function AccountMenu({ children }: { children: React.ReactNode }) {
  const { signedOut } = useUserActions();

  const signOut = async () => {
    const { error } = await authClient.signOut();
    if (error) return;
    signedOut();
    // A full page load also clears the chats and models kept in memory
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={6}
        className="w-52 rounded-md border border-border p-1 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)] ring-0 dark:shadow-[0_12px_32px_-8px_rgb(0_0_0/0.7)]"
      >
        <DropdownMenuItem
          onSelect={signOut}
          className="h-8 gap-2 rounded-sm px-2 text-[13.5px]"
        >
          <LogOutIcon className="text-muted-foreground" strokeWidth={1.75} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
