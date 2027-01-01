"use client";

import {
  ChevronsUpDownIcon,
  FilesIcon,
  HistoryIcon,
  MessageSquareIcon,
  PanelLeftIcon,
  PencilLineIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { SidebarMode } from "@/types/ui";
import { useConversationActions } from "@/zustand/stores/conversation-store";
import {
  useExpandSidebar,
  useIsSheetOpen,
  useIsSidebarCollapsed,
  useSidebarMode,
  useUIActions,
} from "@/zustand/stores/ui-store";
import {
  usePlanLabel,
  useUserEmail,
  useUserInitials,
  useUserName,
} from "@/zustand/stores/user-store";
import { AccountMenu } from "./account-menu";
import { StudyBotMark } from "@/components/global/brand";
import { ChatSearch } from "./chat-search";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Threads } from "./threads";
import { useScrollbar } from "@/hooks/use-scrollbar";

const modes = [
  { value: "chat", label: "Chat", Icon: MessageSquareIcon },
  { value: "write", label: "Write", Icon: PencilLineIcon },
  { value: "templates", label: "Templates", Icon: FilesIcon },
] as const;

const fadeIn =
  "lg:transition-[opacity,visibility] lg:delay-75 lg:duration-175 lg:motion-reduce:transition-none";
const fadeOut =
  "lg:pointer-events-none lg:invisible lg:opacity-0 lg:transition-[opacity,visibility] lg:duration-100 lg:motion-reduce:transition-none";

export function AppSidebar() {
  const collapsed = useIsSidebarCollapsed();
  const sheetOpen = useIsSheetOpen();
  const { sheetOpened, sheetClosed } = useUIActions();

  return (
    <>
      <aside
        aria-label="Sidebar"
        className={cn(
          "relative hidden w-[60px] shrink-0 overflow-clip transition-[width] duration-250 ease-in-out motion-reduce:transition-none sm:block",
          !collapsed && "lg:w-[272px]",
        )}
      >
        <StudyBotMark className="absolute top-[17px] left-[17px]" />
        <div
          className={cn(
            "absolute inset-y-0 left-0 hidden w-[272px] lg:block",
            collapsed ? fadeOut : fadeIn,
          )}
        >
          <SidebarPanel />
        </div>
        <div
          className={cn(
            "absolute inset-y-0 left-0 w-[60px]",
            collapsed ? fadeIn : fadeOut,
          )}
        >
          <SidebarRail />
        </div>
      </aside>

      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => (open ? sheetOpened() : sheetClosed())}
      >
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[min(320px,85vw)] gap-0 border-sidebar-border bg-sidebar p-0 sm:max-w-[320px]"
        >
          <SheetTitle className="sr-only">Chats</SheetTitle>
          <SheetDescription className="sr-only">
            Your chat history and navigation.
          </SheetDescription>
          <SidebarPanel inSheet />
        </SheetContent>
      </Sheet>
    </>
  );
}

function SidebarPanel({ inSheet = false }: { inSheet?: boolean }) {
  const [attachScroll, scrollbar] = useScrollbar<HTMLDivElement>();

  return (
    <div className="relative flex h-full w-full min-w-0 flex-col gap-3 p-3">
      <div className="flex h-9 items-center justify-between pr-0.5 pl-[5px]">
        <div className="flex items-center gap-[9px]">
          {inSheet ? <StudyBotMark /> : <span className="size-[26px]" />}
          <span className="text-base font-semibold tracking-[-0.02em]">
            StudyBot
          </span>
        </div>
        {inSheet ? <SheetHeaderActions /> : <CollapseButton />}
      </div>

      <ModeToggle />
      <ChatSearch />
      <NewChatButton />
      <Separator className="my-0.5" />

      <div
        ref={attachScroll}
        className="scrollbar-none -mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1"
      >
        <Threads className="flex-1" />
      </div>
      {scrollbar}

      {inSheet && <Separator />}
      <AccountButton inSheet={inSheet} />
    </div>
  );
}

function CollapseButton() {
  const { sidebarCollapsed } = useUIActions();
  return (
    <Button
      variant="ghost"
      size="icon"
      className="text-muted-foreground"
      aria-label="Collapse sidebar"
      onClick={sidebarCollapsed}
    >
      <PanelLeftIcon strokeWidth={1.75} />
    </Button>
  );
}

function SheetHeaderActions() {
  return (
    <div className="flex items-center gap-2">
      <ThemeToggle className="max-sm:hidden" />
      <ThemeToggle variant="icon" className="sm:hidden" />
      <SheetClose asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label="Close sidebar"
        >
          <XIcon strokeWidth={1.75} />
        </Button>
      </SheetClose>
    </div>
  );
}

function NewChatButton() {
  const { sheetClosed } = useUIActions();
  const { newChatStarted } = useConversationActions();
  return (
    <Button asChild className="h-9 w-full gap-2 rounded-full text-sm">
      <Link
        href="/chat"
        onClick={() => {
          newChatStarted();
          sheetClosed();
        }}
      >
        <PlusIcon strokeWidth={1.75} />
        New chat
      </Link>
    </Button>
  );
}

function useModeToggle() {
  const mode = useSidebarMode();
  const { sidebarModeChanged } = useUIActions();
  const onValueChange = (value: string) => {
    if (value) sidebarModeChanged(value as SidebarMode);
  };
  return { value: mode, onValueChange };
}

function ModeToggle() {
  const toggle = useModeToggle();

  return (
    <ToggleGroup
      type="single"
      {...toggle}
      spacing={0}
      aria-label="Mode"
      className="w-full overflow-hidden rounded-md border border-input bg-card"
    >
      {modes.map(({ value, label, Icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          aria-label={label}
          title={label}
          className="h-[34px] flex-1 rounded-none! border-l border-input text-muted-foreground first:border-l-0 hover:bg-muted hover:text-foreground data-[state=on]:bg-muted data-[state=on]:text-foreground"
        >
          <Icon className="size-[17px]" strokeWidth={1.75} />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function AccountButton({ inSheet }: { inSheet: boolean }) {
  const name = useUserName();
  const email = useUserEmail();
  const initials = useUserInitials();
  const plan = usePlanLabel();
  const Icon = inSheet ? SettingsIcon : ChevronsUpDownIcon;

  if (!name) return <AccountSkeleton />;

  return (
    <AccountMenu>
      <button
        type="button"
        className="flex items-center gap-2.5 rounded-md p-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
          {initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-medium">
            {name}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {email}
          </span>
        </span>
        <Badge variant="outline" className="h-[22px] rounded-full px-2 text-xs">
          {plan}
        </Badge>
        <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} />
      </button>
    </AccountMenu>
  );
}

function AccountSkeleton() {
  return (
    <div aria-hidden className="flex items-center gap-2.5 p-2">
      <span className="size-8 shrink-0 animate-pulse rounded-full bg-muted" />
      <span className="flex h-9 flex-1 flex-col justify-center gap-2">
        <span className="h-3 w-24 animate-pulse rounded-full bg-muted" />
        <span className="h-2.5 w-32 animate-pulse rounded-full bg-muted" />
      </span>
    </div>
  );
}

function SidebarRail() {
  const name = useUserName();
  const initials = useUserInitials();
  const plan = usePlanLabel();
  const { newChatStarted } = useConversationActions();
  const modeToggle = useModeToggle();

  return (
    <div className="flex h-full flex-col items-center gap-1.5 py-3">
      <span className="h-9 shrink-0" />
      <RailButton label="Expand sidebar">
        <PanelLeftIcon />
      </RailButton>
      <Separator className="my-1 w-7!" />

      <ToggleGroup
        type="single"
        {...modeToggle}
        orientation="vertical"
        spacing={0}
        aria-label="Mode"
        className="gap-0.5 rounded-[10px] border border-input bg-card p-[3px]"
      >
        {modes.map(({ value, label, Icon }) => (
          <Tooltip key={value}>
            <TooltipTrigger asChild>
              <ToggleGroupItem
                value={value}
                aria-label={label}
                className="size-8 min-w-0 rounded-[7px]! border-0 p-0 text-muted-foreground hover:bg-muted hover:text-foreground data-[state=on]:bg-muted data-[state=on]:text-foreground"
              >
                <Icon className="size-[18px]" strokeWidth={1.75} />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>

      <Separator className="my-1 w-7!" />
      <RailButton label="Search chats">
        <SearchIcon />
      </RailButton>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            asChild
            size="icon-lg"
            className="rounded-full [&_svg:not([class*='size-'])]:size-[18px]"
          >
            <Link href="/chat" aria-label="New chat" onClick={newChatStarted}>
              <PlusIcon strokeWidth={1.75} />
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right" className="gap-2">
          New chat <Kbd>⌘K</Kbd>
        </TooltipContent>
      </Tooltip>
      <RailButton label="Chat history">
        <HistoryIcon />
      </RailButton>

      <span className="flex-1" />
      {name ? (
        <AccountMenu>
          <button
            type="button"
            title={`${name} · ${plan}`}
            aria-label={`${name}, ${plan} plan`}
            className="flex size-8 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground shadow-[0_0_0_2px_var(--background),0_0_0_3px_var(--input)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {initials}
          </button>
        </AccountMenu>
      ) : (
        <span
          aria-hidden
          className="size-8 animate-pulse rounded-full bg-muted"
        />
      )}
    </div>
  );
}

function RailButton({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const expandSidebar = useExpandSidebar();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={label}
          onClick={expandSidebar}
          className="text-muted-foreground [&_svg]:stroke-[1.75] [&_svg:not([class*='size-'])]:size-[18px]"
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
