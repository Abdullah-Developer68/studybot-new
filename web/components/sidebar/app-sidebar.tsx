"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronsUpDownIcon,
  CreditCardIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  FilesIcon,
  HistoryIcon,
  LayoutGridIcon,
  LogOutIcon,
  MessageSquareIcon,
  PanelLeftIcon,
  PencilLineIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { StudyBotMark } from "@/components/global/brand";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { api } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import type { AssignmentSummary } from "@/types/assignment";
import type { SidebarMode } from "@/types/ui";
import {
  useAssignments,
  useAssignmentsActions,
  useAssignmentSearchQuery,
} from "@/zustand/stores/assignments-store";
import { useComposerActions } from "@/zustand/stores/composer-store";
import { useConversationActions } from "@/zustand/stores/conversation-store";
import { useSkillsActions } from "@/zustand/stores/skills-store";
import {
  useTemplates,
  useTemplatesActions,
  useTemplateSearchQuery,
  useTemplateStarredOnly,
} from "@/zustand/stores/templates-store";
import { useThreadsActions } from "@/zustand/stores/threads-store";
import {
  useExpandSidebar,
  useIsSheetOpen,
  useIsSidebarCollapsed,
  useUIActions,
} from "@/zustand/stores/ui-store";
import {
  useUser,
  useUserActions,
  useUserSettings,
} from "@/zustand/stores/user-store";
import { ChatSearch } from "./chat-search";
import { Threads } from "./threads";

const modes = [
  {
    value: "chat" as const,
    href: "/chat",
    label: "Chat",
    Icon: MessageSquareIcon,
  },
  {
    value: "write" as const,
    href: "/assignments",
    label: "Write",
    Icon: PencilLineIcon,
  },
  {
    value: "templates" as const,
    href: "/templates",
    label: "Templates",
    Icon: FilesIcon,
  },
];

function useActiveMode(): SidebarMode {
  const pathname = usePathname();
  if (pathname.startsWith("/assignments")) return "write";
  if (pathname.startsWith("/templates")) return "templates";
  return "chat";
}

function formatRelativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `edited ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `edited ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

// Responsive sidebar that adapts its list and actions to Chat, Write, or Templates mode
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
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Switch between Chat, Write, and Templates.
          </SheetDescription>
          <SidebarPanel inSheet />
        </SheetContent>
      </Sheet>
    </>
  );
}

function SidebarPanel({ inSheet = false }: { inSheet?: boolean }) {
  const mode = useActiveMode();
  const pathname = usePathname();
  const [attachScroll, scrollbar] = useScrollbar<HTMLDivElement>();
  const settings = useUserSettings();

  const isTemplateEditor =
    pathname.startsWith("/templates/") && pathname !== "/templates";

  return (
    <div
      className={cn(
        "relative flex h-full w-full min-w-0 flex-col p-3",
        settings.compactSidebar ? "gap-2" : "gap-3",
      )}
    >
      <div className="flex h-9 items-center justify-between pr-0.5 pl-1.5">
        <Link href="/chat" className="flex items-center gap-[9px]">
          <StudyBotMark />
          <span className="text-base font-semibold tracking-[-0.02em]">
            StudyBot
          </span>
        </Link>
        {inSheet ? <SheetHeaderActions /> : <CollapseButton />}
      </div>

      <ModeToggle />

      {mode === "chat" && (
        <>
          <ChatSearch />
          <NewChatButton />
        </>
      )}

      {mode === "write" && <WriteSidebarControls />}

      {mode === "templates" && (
        <TemplatesSidebarControls isEditor={isTemplateEditor} />
      )}

      <Separator className="my-0.5" />

      <div
        ref={attachScroll}
        className="scrollbar-none -mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1"
      >
        {mode === "chat" && <Threads className="flex-1" />}
        {mode === "write" && <RecentAssignmentsList />}
        {mode === "templates" &&
          (isTemplateEditor ? (
            <TemplateEditorSidebarList />
          ) : (
            <LibrarySidebarNav />
          ))}
      </div>
      {scrollbar}

      {inSheet && <Separator />}
      <AccountButton inSheet={inSheet} />
    </div>
  );
}

function WriteSidebarControls() {
  const router = useRouter();
  const query = useAssignmentSearchQuery();
  const { searchQueryChanged, assignmentAdded } = useAssignmentsActions();
  const { sheetClosed } = useUIActions();
  const [creating, setCreating] = useState(false);

  const createNew = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const { data } = await api.post<{ assignment: AssignmentSummary }>(
        "/assignments",
        { title: "Untitled assignment" },
      );
      assignmentAdded(data.assignment);
      sheetClosed();
      router.push(`/assignments/${data.assignment.id}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <InputGroup className="h-[34px] rounded-md border-input bg-card dark:bg-card">
        <InputGroupInput
          value={query}
          onChange={(e) => searchQueryChanged(e.target.value)}
          placeholder="Search assignments"
          aria-label="Search assignments"
          className="text-[13px] placeholder:text-muted-foreground"
        />
        <InputGroupAddon align="inline-end" className="pr-2.5">
          <SearchIcon className="size-3.5 text-faint" strokeWidth={1.75} />
        </InputGroupAddon>
      </InputGroup>
      <Button
        onClick={createNew}
        disabled={creating}
        className="h-9 w-full gap-2 rounded-full text-sm"
      >
        <PlusIcon strokeWidth={1.75} />
        {creating ? "Creating…" : "New assignment"}
      </Button>
    </>
  );
}

function RecentAssignmentsList() {
  const pathname = usePathname();
  const router = useRouter();
  const items = useAssignments();
  const query = useAssignmentSearchQuery().trim().toLowerCase();
  const { assignmentRemoved } = useAssignmentsActions();
  const { sheetClosed } = useUIActions();

  const filtered = query
    ? items.filter(
        (a) =>
          a.title.toLowerCase().includes(query) ||
          (a.course?.toLowerCase().includes(query) ?? false),
      )
    : items;

  const deleteAssignment = async (id: string) => {
    try {
      await api.delete(`/assignments/${encodeURIComponent(id)}`);
      assignmentRemoved(id);
      if (pathname === `/assignments/${id}`) {
        router.push("/assignments");
      }
    } catch {
      // Ignore transient failure
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-xs font-medium text-muted-foreground">
          Recent
        </span>
        <Link
          href="/assignments"
          onClick={sheetClosed}
          className="text-[11.5px] text-muted-foreground hover:text-foreground"
        >
          All ({items.length})
        </Link>
      </div>

      {filtered.length === 0 ? (
        <p className="px-2 py-6 text-center text-xs text-muted-foreground">
          No assignments yet.
        </p>
      ) : (
        filtered.map((item) => {
          const active = pathname === `/assignments/${item.id}`;
          return (
            <div
              key={item.id}
              className={cn(
                "group flex items-center gap-2 rounded-md py-1.5 pr-1 pl-2 transition-colors hover:bg-muted",
                active && "bg-muted",
              )}
            >
              <Link
                href={`/assignments/${item.id}`}
                onClick={sheetClosed}
                className="flex min-w-0 flex-1 items-center gap-2.5"
              >
                <Image
                  src={
                    item.fileFormat === "pdf"
                      ? "/icons/files/pdf.svg"
                      : "/icons/files/word.svg"
                  }
                  alt={item.fileFormat}
                  width={22}
                  height={22}
                  className="size-[22px] shrink-0"
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate text-[13px]",
                      active
                        ? "font-medium text-foreground"
                        : "text-foreground",
                    )}
                  >
                    {item.title}
                  </span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">
                    {item.course ? `${item.course} · ` : ""}
                    {formatRelativeTime(item.updatedAt)}
                  </span>
                </span>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Options for ${item.title}`}
                  className="flex size-6 shrink-0 items-center justify-center rounded-sm text-faint hover:bg-input hover:text-foreground"
                >
                  <EllipsisVerticalIcon
                    className="size-3.5"
                    strokeWidth={1.75}
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem
                    onClick={() => router.push(`/assignments/${item.id}`)}
                  >
                    <PencilLineIcon className="size-3.5" strokeWidth={1.75} />
                    Open editor
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => deleteAssignment(item.id)}
                  >
                    <Trash2Icon className="size-3.5" strokeWidth={1.75} />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        })
      )}
    </div>
  );
}

function TemplatesSidebarControls({ isEditor }: { isEditor: boolean }) {
  const query = useTemplateSearchQuery();
  const { searchQueryChanged, uploadDialogChanged, createDialogChanged } =
    useTemplatesActions();

  return (
    <>
      <InputGroup className="h-[34px] rounded-md border-input bg-card dark:bg-card">
        <InputGroupInput
          value={query}
          onChange={(e) => searchQueryChanged(e.target.value)}
          placeholder="Search templates"
          aria-label="Search templates"
          className="text-[13px] placeholder:text-muted-foreground"
        />
        <InputGroupAddon align="inline-end" className="pr-2.5">
          <SearchIcon className="size-3.5 text-faint" strokeWidth={1.75} />
        </InputGroupAddon>
      </InputGroup>

      {isEditor ? (
        <div className="flex items-center gap-2">
          <Button
            onClick={() => createDialogChanged(true)}
            className="h-9 flex-1 gap-1.5 rounded-full text-xs"
          >
            <PlusIcon className="size-3.5" strokeWidth={1.75} />
            New template
          </Button>
          <Button
            variant="outline"
            onClick={() => uploadDialogChanged(true)}
            className="h-9 gap-1.5 rounded-full bg-card px-3 text-xs dark:bg-card"
          >
            <UploadIcon className="size-3.5" strokeWidth={1.75} />
            Upload
          </Button>
        </div>
      ) : (
        <Button
          onClick={() => uploadDialogChanged(true)}
          className="h-9 w-full gap-2 rounded-full text-sm"
        >
          <UploadIcon className="size-4" strokeWidth={1.75} />
          Upload
        </Button>
      )}
    </>
  );
}

function LibrarySidebarNav() {
  const templates = useTemplates();
  const assignments = useAssignments();
  const starredOnly = useTemplateStarredOnly();
  const { starredOnlyChanged, categoryFilterChanged } = useTemplatesActions();
  const { sheetClosed } = useUIActions();
  const pathname = usePathname();
  const router = useRouter();

  const starredCount = templates.filter((t) => t.starred).length;

  return (
    <nav aria-label="Library" className="flex flex-col gap-0.5">
      <p className="flex h-8 items-center px-2 text-xs font-medium text-muted-foreground">
        Library
      </p>
      <button
        type="button"
        onClick={() => {
          starredOnlyChanged(false);
          categoryFilterChanged("all");
          sheetClosed();
          router.push("/templates");
        }}
        className={cn(
          "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] text-muted-foreground hover:bg-muted hover:text-foreground",
          pathname === "/templates" &&
            !starredOnly &&
            "bg-muted font-medium text-foreground",
        )}
      >
        <LayoutGridIcon className="size-4" strokeWidth={1.75} />
        <span className="flex-1 text-left">All templates</span>
        <span className="text-xs text-muted-foreground">
          {templates.length}
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          starredOnlyChanged(true);
          sheetClosed();
          router.push("/templates");
        }}
        className={cn(
          "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] text-muted-foreground hover:bg-muted hover:text-foreground",
          pathname === "/templates" &&
            starredOnly &&
            "bg-muted font-medium text-foreground",
        )}
      >
        <StarIcon className="size-4" strokeWidth={1.75} />
        <span className="flex-1 text-left">Starred</span>
        <span className="text-xs text-muted-foreground">{starredCount}</span>
      </button>

      <Link
        href="/assignments"
        onClick={sheetClosed}
        className={cn(
          "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] text-muted-foreground hover:bg-muted hover:text-foreground",
          pathname === "/assignments" && "bg-muted font-medium text-foreground",
        )}
      >
        <FileTextIcon className="size-4" strokeWidth={1.75} />
        <span className="flex-1 text-left">Assignments</span>
        <span className="text-xs text-muted-foreground">
          {assignments.length}
        </span>
      </Link>
    </nav>
  );
}

function TemplateEditorSidebarList() {
  const pathname = usePathname();
  const templates = useTemplates();
  const query = useTemplateSearchQuery().trim().toLowerCase();
  const { sheetClosed } = useUIActions();

  const filtered = query
    ? templates.filter((t) => t.name.toLowerCase().includes(query))
    : templates;

  const mine = filtered.filter((t) => t.userId !== null);
  const builtin = filtered.filter((t) => t.userId === null);

  return (
    <div className="flex flex-col gap-3">
      {mine.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
            Your templates
          </p>
          {mine.map((t) => (
            <Link
              key={t.id}
              href={`/templates/${t.id}`}
              onClick={sheetClosed}
              className={cn(
                "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-muted",
                pathname === `/templates/${t.id}` && "bg-muted font-medium",
              )}
            >
              <FileTextIcon
                className="size-4 shrink-0 text-muted-foreground"
                strokeWidth={1.75}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{t.name}</span>
                <span className="block text-[11.5px] text-muted-foreground">
                  {t.fields.length} fields
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-0.5">
        <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
          Built-in
        </p>
        {builtin.map((t) => (
          <Link
            key={t.id}
            href={`/templates/${t.id}`}
            onClick={sheetClosed}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-muted",
              pathname === `/templates/${t.id}` && "bg-muted font-medium",
            )}
          >
            <FileTextIcon
              className="size-4 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{t.name}</span>
              <span className="block text-[11.5px] text-muted-foreground">
                {t.fields.length} fields
                {t.isDefault ? " · default" : ""}
              </span>
            </span>
          </Link>
        ))}
      </div>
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
  return (
    <Button asChild className="h-9 w-full gap-2 rounded-full text-sm">
      <Link href="/chat" onClick={sheetClosed}>
        <PlusIcon strokeWidth={1.75} />
        New chat
      </Link>
    </Button>
  );
}

function ModeToggle() {
  const activeMode = useActiveMode();
  const { sheetClosed } = useUIActions();

  return (
    <nav
      aria-label="Mode"
      className="flex w-full overflow-hidden rounded-md border border-input bg-card"
    >
      {modes.map(({ value, href, label, Icon }) => {
        const active = activeMode === value;
        return (
          <Link
            key={value}
            href={href}
            onClick={sheetClosed}
            aria-label={label}
            title={label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-[34px] flex-1 items-center justify-center border-l border-input text-muted-foreground transition-colors first:border-l-0 hover:bg-muted hover:text-foreground",
              active && "bg-muted text-foreground",
            )}
          >
            <Icon className="size-[17px]" strokeWidth={1.75} />
          </Link>
        );
      })}
    </nav>
  );
}

function AccountButton({ inSheet }: { inSheet: boolean }) {
  const user = useUser();
  const { signedOut } = useUserActions();
  const { sheetClosed } = useUIActions();
  const { conversationCleared } = useConversationActions();
  const { composerCleared } = useComposerActions();
  const { threadsLoaded } = useThreadsActions();
  const { skillsLoaded } = useSkillsActions();
  const { assignmentsLoaded, activeAssignmentCleared } =
    useAssignmentsActions();
  const { templatesLoaded } = useTemplatesActions();
  const router = useRouter();

  const handleSignOut = async () => {
    await authClient.signOut().catch(() => {});
    signedOut();
    conversationCleared();
    composerCleared();
    threadsLoaded([]);
    skillsLoaded([]);
    assignmentsLoaded([]);
    activeAssignmentCleared();
    templatesLoaded([]);
    sheetClosed();
    router.replace("/sign-in");
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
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
          <Badge
            variant="outline"
            className="h-[22px] rounded-full px-2 text-xs"
          >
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
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-56">
        <DropdownMenuItem asChild>
          <Link href="/settings" onClick={sheetClosed}>
            <SettingsIcon className="size-4" strokeWidth={1.75} />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/pricing" onClick={sheetClosed}>
            <CreditCardIcon className="size-4" strokeWidth={1.75} />
            Plans & pricing
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
          <LogOutIcon className="size-4" strokeWidth={1.75} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Collapsed icon rail (60px wide)
function SidebarRail({ className }: { className?: string }) {
  const user = useUser();
  const activeMode = useActiveMode();

  return (
    <aside
      aria-label="Sidebar"
      className={cn(
        "w-[60px] shrink-0 flex-col items-center gap-1.5 py-3",
        className,
      )}
    >
      <Link href="/chat">
        <StudyBotMark className="mb-1 size-7 rounded-md" />
      </Link>
      <RailButton label="Expand sidebar">
        <PanelLeftIcon />
      </RailButton>
      <Separator className="my-1 w-7!" />

      <nav
        aria-label="Mode"
        className="flex flex-col gap-0.5 rounded-[10px] border border-input bg-card p-[3px]"
      >
        {modes.map(({ value, href, label, Icon }) => {
          const active = activeMode === value;
          return (
            <Tooltip key={value}>
              <TooltipTrigger asChild>
                <Link
                  href={href}
                  aria-label={label}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-[7px] text-muted-foreground hover:bg-muted hover:text-foreground",
                    active && "bg-muted text-foreground",
                  )}
                >
                  <Icon className="size-[18px]" strokeWidth={1.75} />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">{label}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>

      <Separator className="my-1 w-7!" />
      <RailButton label="Search">
        <SearchIcon />
      </RailButton>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            asChild
            size="icon-lg"
            className="rounded-full [&_svg:not([class*='size-'])]:size-[18px]"
          >
            <Link href="/chat" aria-label="New chat">
              <PlusIcon strokeWidth={1.75} />
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right" className="gap-2">
          New chat <Kbd>⌘K</Kbd>
        </TooltipContent>
      </Tooltip>
      <RailButton label="History">
        <HistoryIcon />
      </RailButton>

      <span className="flex-1" />
      <Link
        href="/settings"
        title={`${user.name} · ${user.plan}`}
        aria-label={`${user.name}, ${user.plan} plan`}
        className="flex size-8 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground shadow-[0_0_0_2px_var(--background),0_0_0_3px_var(--input)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {user.initials}
      </Link>
    </aside>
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
