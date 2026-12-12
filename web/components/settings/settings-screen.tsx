"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
  BellIcon,
  CheckIcon,
  CreditCardIcon,
  FilesIcon,
  LogOutIcon,
  MenuIcon,
  MonitorIcon,
  MoonIcon,
  ShieldIcon,
  SparklesIcon,
  SunIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import type { UserSettingsData } from "@/types/user";
import { useModels, useModelsActions } from "@/zustand/stores/models-store";
import { useTemplates } from "@/zustand/stores/templates-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import {
  useUser,
  useUserActions,
  useUserSettings,
} from "@/zustand/stores/user-store";

type SettingsTab =
  "general" | "ai" | "templates" | "billing" | "notifications" | "privacy";

const NAV_ITEMS: Array<{
  id: SettingsTab;
  label: string;
  Icon: typeof UserIcon;
}> = [
  { id: "general", label: "General", Icon: UserIcon },
  { id: "ai", label: "AI & humanizer", Icon: SparklesIcon },
  { id: "templates", label: "Templates & export", Icon: FilesIcon },
  { id: "billing", label: "Plan & billing", Icon: CreditCardIcon },
  { id: "notifications", label: "Notifications", Icon: BellIcon },
  { id: "privacy", label: "Privacy & data", Icon: ShieldIcon },
];

const DEFAULT_FREE_MODEL_ID = "nemotron-3-5-super-vl";
const FREE_EMBEDDING_MODEL_ID = "nvidia/nemotron-3.5-embed-1b:free";

function getApiErrorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const msg = err.response?.data?.error?.message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

// Settings screen matching Figcraft 04 Settings
export function SettingsScreen() {
  const router = useRouter();
  const user = useUser();
  const storedSettings = useUserSettings();
  const userActions = useUserActions();
  const { sheetOpened } = useUIActions();
  const models = useModels();
  const modelsActions = useModelsActions();
  const templates = useTemplates();
  const { setTheme } = useTheme();

  const [tab, setTab] = useState<SettingsTab>("general");
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftPatch, setDraftPatch] = useState<Partial<UserSettingsData>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const mergeDraft = (patch: Partial<UserSettingsData>): UserSettingsData => ({
    ...storedSettings,
    ...patch,
    humanizerDefaults: {
      ...storedSettings.humanizerDefaults,
      ...patch.humanizerDefaults,
    },
    exportDefaults: {
      ...storedSettings.exportDefaults,
      ...patch.exportDefaults,
    },
    notifications: {
      ...storedSettings.notifications,
      ...patch.notifications,
    },
    privacy: {
      ...storedSettings.privacy,
      ...patch.privacy,
    },
  });

  const name = draftName ?? user.name;
  const draft = mergeDraft(draftPatch);

  const unlockedModels = models.filter((m) => !m.locked);
  const fallbackModelId =
    unlockedModels[0]?.id ?? models[0]?.id ?? DEFAULT_FREE_MODEL_ID;
  const effectiveDefaultModelId =
    draft.defaultModelId && models.some((m) => m.id === draft.defaultModelId)
      ? draft.defaultModelId
      : fallbackModelId;

  const setName = (next: string) => setDraftName(next);
  const setDraft = (updater: (prev: UserSettingsData) => UserSettingsData) => {
    setDraftPatch((prevPatch) => updater(mergeDraft(prevPatch)));
  };

  const handleSave = async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    const payloadSettings: UserSettingsData = {
      ...draft,
      defaultModelId: effectiveDefaultModelId || null,
    };
    try {
      await api.patch("/settings", {
        name: name.trim() || user.name,
        ...payloadSettings,
      });
      userActions.profileUpdated(name.trim() || user.name);
      userActions.settingsUpdated(payloadSettings);
      if (effectiveDefaultModelId) {
        modelsActions.modelSelected(effectiveDefaultModelId);
      }
      setTheme(payloadSettings.theme);
      setDraftName(null);
      setDraftPatch({});
      setSavedToast(true);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setSavedToast(false), 2000);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not save your settings."));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setError(null);
    setDraftName(null);
    setDraftPatch({});
    setTheme(storedSettings.theme);
  };

  const handleSignOut = async () => {
    await authClient.signOut().catch(() => {});
    userActions.signedOut();
    router.replace("/sign-in");
    router.refresh();
  };

  const handleDeleteAccount = async () => {
    if (deleting) return;
    const ok = window.confirm(
      "Permanently delete your StudyBot account and all saved chats, assignments, and templates?",
    );
    if (!ok) return;
    setError(null);
    setDeleting(true);
    try {
      await api.delete("/settings");
      await authClient.signOut().catch(() => {});
      userActions.signedOut();
      router.push("/sign-in");
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not delete your account."));
      setDeleting(false);
    }
  };

  const creditPct = Math.min(
    100,
    Math.round((user.creditsUsed / Math.max(1, user.creditsLimit)) * 100),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-3 sm:px-5">
        <Button
          variant="ghost"
          size="icon-lg"
          className="sm:hidden"
          aria-label="Open sidebar"
          onClick={sheetOpened}
        >
          <MenuIcon className="size-5" strokeWidth={1.75} />
        </Button>

        <h1 className="flex-1 text-[15px] font-medium sm:text-sm">Settings</h1>

        <ThemeToggle className="hidden sm:flex" />
        <ThemeToggle variant="icon" className="sm:hidden" />

        <Button
          variant="ghost"
          size="sm"
          onClick={handleCancel}
          className="h-8 rounded-full px-3 text-[13px] text-muted-foreground"
        >
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          disabled={saving}
          className="h-8 gap-1.5 rounded-full px-4 text-[13px]"
        >
          {savedToast ? (
            <>
              <CheckIcon className="size-3.5" />
              Saved
            </>
          ) : saving ? (
            "Saving…"
          ) : (
            "Save"
          )}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Left Settings Sub-Nav */}
        <aside className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-border p-3 md:w-[228px] md:flex-col md:border-r md:border-b-0">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "flex h-9 shrink-0 items-center gap-2.5 rounded-md px-3 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                tab === id && "bg-muted font-medium text-foreground",
              )}
            >
              <Icon className="size-4" strokeWidth={1.75} />
              <span className="flex-1 text-left">{label}</span>
              {id === "billing" && (
                <Badge
                  variant="outline"
                  className="hidden h-5 rounded-full px-2 text-[11px] md:inline-flex"
                >
                  {user.plan}
                </Badge>
              )}
            </button>
          ))}

          <div className="my-2 hidden h-px bg-border md:block" />

          <button
            type="button"
            onClick={handleSignOut}
            className="hidden h-9 items-center gap-2.5 rounded-md px-3 text-[13.5px] text-muted-foreground hover:bg-muted hover:text-foreground md:flex"
          >
            <LogOutIcon className="size-4" strokeWidth={1.75} />
            Sign out
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDeleteAccount}
            className="hidden h-9 items-center gap-2.5 rounded-md px-3 text-[13.5px] text-destructive hover:bg-destructive/10 disabled:opacity-50 md:flex"
          >
            <Trash2Icon className="size-4" strokeWidth={1.75} />
            {deleting ? "Deleting…" : "Delete account"}
          </button>
        </aside>

        {/* Right Tab Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8">
          <div className="mx-auto flex w-full max-w-[740px] flex-col gap-5">
            {error && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Dismiss error"
                  className="shrink-0 rounded p-0.5 hover:bg-destructive/15"
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
            )}

            {tab === "general" && (
              <>
                <section className="rounded-xl border border-border bg-card p-6">
                  <h2 className="text-[15px] font-semibold">Profile</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    How you appear on exports and title pages.
                  </p>

                  <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start">
                    <div className="flex flex-col items-center gap-2.5">
                      <span className="flex size-16 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground">
                        {user.initials}
                      </span>
                    </div>

                    <div className="grid flex-1 gap-4 sm:grid-cols-2">
                      <div>
                        <Label className="text-xs font-medium">Full name</Label>
                        <Input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="mt-1.5 h-10"
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-medium">Email</Label>
                        <div className="mt-1.5 flex h-10 items-center justify-between rounded-md border border-input bg-background/50 px-3 text-sm text-muted-foreground">
                          <span className="truncate">{user.email}</span>
                          {user.emailVerified ? (
                            <Badge className="shrink-0 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400">
                              ✓ Verified
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="shrink-0 text-xs text-muted-foreground"
                            >
                              Unverified
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border border-border bg-card p-6">
                  <h2 className="text-[15px] font-semibold">Appearance</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Same as the sun and moon toggle in the header.
                  </p>

                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {(
                      [
                        { id: "light", label: "Light", Icon: SunIcon },
                        { id: "dark", label: "Dark", Icon: MoonIcon },
                        { id: "system", label: "System", Icon: MonitorIcon },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = draft.theme === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setDraft((s) => ({ ...s, theme: id }));
                            setTheme(id);
                          }}
                          className={cn(
                            "flex flex-col items-start gap-4 rounded-xl border p-4 text-left transition-colors",
                            active
                              ? "border-2 border-foreground"
                              : "border-border hover:bg-muted/40",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-9 items-center justify-center rounded-lg",
                              active
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            <Icon className="size-4" strokeWidth={1.75} />
                          </span>
                          <div className="flex w-full items-center justify-between">
                            <span className="text-sm font-medium">{label}</span>
                            <span
                              className={cn(
                                "size-4 rounded-full border",
                                active
                                  ? "border-4 border-foreground"
                                  : "border-input",
                              )}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                    <div>
                      <p className="text-sm font-medium">Compact sidebar</p>
                      <p className="text-xs text-muted-foreground">
                        Tighter rows, more chats on screen.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.compactSidebar}
                      onClick={() =>
                        setDraft((s) => ({
                          ...s,
                          compactSidebar: !s.compactSidebar,
                        }))
                      }
                      className={cn(
                        "relative h-6 w-10 rounded-full transition-colors",
                        draft.compactSidebar ? "bg-foreground" : "bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 left-0.5 size-5 rounded-full bg-card transition-transform",
                          draft.compactSidebar && "translate-x-4",
                        )}
                      />
                    </button>
                  </div>
                </section>

                <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-6">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15px] font-semibold">
                        {user.plan} plan
                      </h2>
                      <Badge
                        variant="secondary"
                        className="rounded-full text-xs"
                      >
                        Active
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {user.planTier === "free"
                        ? "£0 / month"
                        : user.planTier === "max"
                          ? "£11.99 / month · billed yearly"
                          : "£5.59 / month · billed yearly"}
                    </p>
                  </div>

                  <div className="flex items-center gap-5">
                    <div className="w-44">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          Credits used
                        </span>
                        <span className="font-mono font-medium">
                          {user.creditsUsed.toLocaleString()} /{" "}
                          {user.creditsLimit.toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-foreground"
                          style={{ width: `${creditPct}%` }}
                        />
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      asChild
                      className="h-9 rounded-full px-4 text-xs"
                    >
                      <Link href="/pricing">Manage plan</Link>
                    </Button>
                  </div>
                </section>

                <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 md:hidden">
                  <h2 className="text-[15px] font-semibold">Account</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSignOut}
                      className="h-9 gap-1.5 rounded-full px-4 text-xs"
                    >
                      <LogOutIcon className="size-3.5" strokeWidth={1.75} />
                      Sign out
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={deleting}
                      onClick={handleDeleteAccount}
                      className="h-9 gap-1.5 rounded-full px-4 text-xs"
                    >
                      <Trash2Icon className="size-3.5" strokeWidth={1.75} />
                      {deleting ? "Deleting…" : "Delete account"}
                    </Button>
                  </div>
                </section>
              </>
            )}

            {tab === "ai" && (
              <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6">
                <div>
                  <h2 className="text-[15px] font-semibold">AI & humanizer</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Default model for chat and default Sapling humanizer
                    settings for assignments.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="text-xs font-medium">Default model</Label>
                    <select
                      value={effectiveDefaultModelId}
                      onChange={(e) =>
                        setDraft((s) => ({
                          ...s,
                          defaultModelId: e.target.value,
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none"
                    >
                      {models.map((m) => (
                        <option key={m.id} value={m.id} disabled={m.locked}>
                          {m.locked ? `${m.name} (Max)` : m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label className="text-xs font-medium">
                      Humanizer tone
                    </Label>
                    <select
                      value={draft.humanizerDefaults.tone}
                      onChange={(e) =>
                        setDraft((s) => ({
                          ...s,
                          humanizerDefaults: {
                            ...s.humanizerDefaults,
                            tone: e.target.value,
                          },
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none"
                    >
                      <option value="university">University</option>
                      <option value="academic">Academic</option>
                      <option value="high_school">High School</option>
                      <option value="doctorate">Doctorate</option>
                      <option value="journalist">Journalist</option>
                      <option value="marketing">Marketing</option>
                    </select>
                  </div>

                  <div>
                    <Label className="text-xs font-medium">
                      Humanizer strength
                    </Label>
                    <select
                      value={draft.humanizerDefaults.strength}
                      onChange={(e) =>
                        setDraft((s) => ({
                          ...s,
                          humanizerDefaults: {
                            ...s.humanizerDefaults,
                            strength: e.target.value as
                              "quality" | "balanced" | "more_human",
                          },
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none"
                    >
                      <option value="quality">Light (Quality)</option>
                      <option value="balanced">Balanced</option>
                      <option value="more_human">Strong (More Human)</option>
                    </select>
                  </div>

                  <div>
                    <Label className="text-xs font-medium">
                      Embedding model
                    </Label>
                    <div className="mt-1.5 flex h-10 items-center justify-between gap-2 rounded-md border border-input bg-background/50 px-3 text-xs text-muted-foreground">
                      <span className="truncate font-mono">
                        {FREE_EMBEDDING_MODEL_ID}
                      </span>
                      <Badge
                        variant="secondary"
                        className="shrink-0 rounded-full px-2 text-[10.5px]"
                      >
                        Free
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-4">
                  <div>
                    <p className="text-sm font-medium">
                      Keep citations and quotes
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Locks inline citations and direct quotes during rewriting.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.humanizerDefaults.keepCitations}
                    onClick={() =>
                      setDraft((s) => ({
                        ...s,
                        humanizerDefaults: {
                          ...s.humanizerDefaults,
                          keepCitations: !s.humanizerDefaults.keepCitations,
                        },
                      }))
                    }
                    className={cn(
                      "relative h-6 w-10 rounded-full transition-colors",
                      draft.humanizerDefaults.keepCitations
                        ? "bg-foreground"
                        : "bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 left-0.5 size-5 rounded-full bg-card transition-transform",
                        draft.humanizerDefaults.keepCitations &&
                          "translate-x-4",
                      )}
                    />
                  </button>
                </div>
              </section>
            )}

            {tab === "templates" && (
              <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6">
                <div>
                  <h2 className="text-[15px] font-semibold">
                    Templates & export
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Default assignment template and document export format.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="text-xs font-medium">
                      Default template
                    </Label>
                    <select
                      value={draft.defaultTemplateId ?? ""}
                      onChange={(e) =>
                        setDraft((s) => ({
                          ...s,
                          defaultTemplateId: e.target.value || null,
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none"
                    >
                      <option value="">None</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label className="text-xs font-medium">
                      Preferred export format
                    </Label>
                    <select
                      value={draft.exportDefaults.defaultFormat}
                      onChange={(e) =>
                        setDraft((s) => ({
                          ...s,
                          exportDefaults: {
                            ...s.exportDefaults,
                            defaultFormat: e.target.value as "docx" | "pdf",
                          },
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none"
                    >
                      <option value="docx">Word document (.docx)</option>
                      <option value="pdf">Submission PDF (.pdf)</option>
                    </select>
                  </div>
                </div>
              </section>
            )}

            {tab === "billing" && (
              <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[15px] font-semibold">
                      Plan & billing
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Current tier: {user.plan} (
                      {user.creditsBalance.toLocaleString()} credits remaining).
                    </p>
                  </div>
                  <Button asChild className="h-9 rounded-full px-4 text-xs">
                    <Link href="/pricing">View plans & upgrade</Link>
                  </Button>
                </div>
              </section>
            )}

            {tab === "notifications" && (
              <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
                <h2 className="text-[15px] font-semibold">Notifications</h2>
                {(
                  [
                    {
                      key: "scanComplete",
                      title: "AI scan completion",
                      desc: "Notify when a long document scan finishes.",
                    },
                    {
                      key: "creditAlerts",
                      title: "Low credit alerts",
                      desc: "Warn when you reach 80% of your monthly allowance.",
                    },
                    {
                      key: "productUpdates",
                      title: "Product updates",
                      desc: "Occasional emails when new templates or models arrive.",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between border-t border-border pt-3.5 first:border-t-0 first:pt-0"
                  >
                    <div>
                      <p className="text-sm font-medium">{item.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.notifications[item.key]}
                      onClick={() =>
                        setDraft((s) => ({
                          ...s,
                          notifications: {
                            ...s.notifications,
                            [item.key]: !s.notifications[item.key],
                          },
                        }))
                      }
                      className={cn(
                        "relative h-6 w-10 rounded-full transition-colors",
                        draft.notifications[item.key]
                          ? "bg-foreground"
                          : "bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 left-0.5 size-5 rounded-full bg-card transition-transform",
                          draft.notifications[item.key] && "translate-x-4",
                        )}
                      />
                    </button>
                  </div>
                ))}
              </section>
            )}

            {tab === "privacy" && (
              <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
                <h2 className="text-[15px] font-semibold">Privacy & data</h2>
                {(
                  [
                    {
                      key: "zeroDataRetention",
                      title: "Zero data retention routing",
                      desc: "Route model requests to providers that do not retain prompts.",
                    },
                    {
                      key: "noTraining",
                      title: "Never train on my work",
                      desc: "Keep essays, notes, and uploaded slides out of training datasets.",
                    },
                    {
                      key: "saveHistory",
                      title: "Save chat & scan history",
                      desc: "Keep your conversations and AI scan logs synced across devices.",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between border-t border-border pt-3.5 first:border-t-0 first:pt-0"
                  >
                    <div>
                      <p className="text-sm font-medium">{item.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.privacy[item.key]}
                      onClick={() =>
                        setDraft((s) => ({
                          ...s,
                          privacy: {
                            ...s.privacy,
                            [item.key]: !s.privacy[item.key],
                          },
                        }))
                      }
                      className={cn(
                        "relative h-6 w-10 rounded-full transition-colors",
                        draft.privacy[item.key] ? "bg-foreground" : "bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 left-0.5 size-5 rounded-full bg-card transition-transform",
                          draft.privacy[item.key] && "translate-x-4",
                        )}
                      />
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
