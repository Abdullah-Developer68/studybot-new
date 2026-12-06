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
import { useThreadsActions } from "@/zustand/stores/threads-store";
import {
  useExpandSidebar,
  useIsSheetOpen,
  useIsSidebarCollapsed,
  useSidebarMode,
  useUIActions,
} from "@/zustand/stores/ui-store";
import { useUser } from "@/zustand/stores/user-store";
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

// Responsive sidebar:
// - Desktop: full column that collapses to an icon rail
// - Tablet: icon rail, full sidebar opens in a sheet
// - Phone: hidden, opens in a sheet from the header
export function AppSidebar() {
  const collapsed = useIsSidebarCollapsed();
  const sheetOpen = useIsSheetOpen();
  const { sheetOpened, sheetClosed } = useUIActions();

  return (
    <>
      <aside
        aria-label="Sidebar"
        className={cn(
          "hidden w-[272px] shrink-0 lg:flex",
          collapsed && "lg:hidden",
        )}
      >
        <SidebarPanel />
      </aside>

      <SidebarRail
        className={cn("hidden sm:flex", !collapsed && "lg:hidden")}
      />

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

// Full sidebar content shared by the desktop column and the sheet
function SidebarPanel({ inSheet = false }: { inSheet?: boolean }) {
  const [attachScroll, scrollbar] = useScrollbar<HTMLDivElement>();

  return (
    <div className="relative flex h-full w-full min-w-0 flex-col gap-3 p-3">
      <div className="flex h-9 items-center justify-between pr-0.5 pl-1.5">
        <div className="flex items-center gap-[9px]">
          <StudyBotMark />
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

function useStartNewChat() {
  const { newChatStarted } = useThreadsActions();
  const { sheetClosed } = useUIActions();
  return () => {
    newChatStarted();
    sheetClosed();
  };
}

function NewChatButton() {
  const startNewChat = useStartNewChat();
  return (
    <Button
      className="h-9 w-full gap-2 rounded-full text-sm"
      onClick={startNewChat}
    >
      <PlusIcon strokeWidth={1.75} />
      New chat
    </Button>
  );
}

function useModeToggle() {
  const mode = useSidebarMode();
  const { sidebarModeChanged } = useUIActions();
  // Radix sends "" when clicking the active item; ignore it to keep one mode selected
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
  const user = useUser();

  return (
    <button
      type="button"
      className="flex items-center gap-2.5 rounded-md p-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
        {user.initials}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium">
          {user.name}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {user.email}
        </span>
      </span>
      <Badge variant="outline" className="h-[22px] rounded-full px-2 text-xs">
        {user.plan}
      </Badge>
      {inSheet ? (
        <SettingsIcon
          className="size-4 text-muted-foreground"
          strokeWidth={1.75}
        />
      ) : (
        <ChevronsUpDownIcon
          className="size-4 text-muted-foreground"
          strokeWidth={1.75}
        />
      )}
    </button>
  );
}

// Collapsed icon rail (60px wide)
function SidebarRail({ className }: { className?: string }) {
  const user = useUser();
  const modeToggle = useModeToggle();
  const startNewChat = useStartNewChat();

  return (
    <aside
      aria-label="Sidebar"
      className={cn(
        "w-[60px] shrink-0 flex-col items-center gap-1.5 py-3",
        className,
      )}
    >
      <StudyBotMark className="mb-1 size-7 rounded-md" />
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
            size="icon-lg"
            className="rounded-full [&_svg:not([class*='size-'])]:size-[18px]"
            aria-label="New chat"
            onClick={startNewChat}
          >
            <PlusIcon strokeWidth={1.75} />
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
      <button
        type="button"
        title={`${user.name} · ${user.plan}`}
        aria-label={`${user.name}, ${user.plan} plan`}
        className="flex size-8 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground shadow-[0_0_0_2px_var(--background),0_0_0_3px_var(--input)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {user.initials}
      </button>
    </aside>
  );
}

// Icon button in the rail; clicking opens the full sidebar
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
