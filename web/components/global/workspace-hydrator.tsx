"use client";

import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon, ExternalLinkIcon, XIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import type { AssignmentSummary } from "@/types/assignment";
import type { Thread } from "@/types/chat";
import type { Model } from "@/types/model";
import type { Skill } from "@/types/skill";
import type { TemplateItem } from "@/types/template";
import type { User, UserSettingsData } from "@/types/user";
import { useAssignmentsActions } from "@/zustand/stores/assignments-store";
import { useModelsActions } from "@/zustand/stores/models-store";
import { useSkillsActions } from "@/zustand/stores/skills-store";
import { useTemplatesActions } from "@/zustand/stores/templates-store";
import { useThreadsActions } from "@/zustand/stores/threads-store";
import {
  useShareTitle,
  useShareUrl,
  useUIActions,
} from "@/zustand/stores/ui-store";
import {
  useIsWorkspaceHydrated,
  useUserActions,
} from "@/zustand/stores/user-store";
import { ExportDialog } from "./export-dialog";

type BootstrapResponse = {
  user: User;
  settings: UserSettingsData;
  chats: Thread[];
  skills: Skill[];
  models: Model[];
  templates: TemplateItem[];
  assignments: AssignmentSummary[];
};

let bootstrapInFlight: Promise<BootstrapResponse> | null = null;

function fetchBootstrapOnce() {
  if (!bootstrapInFlight) {
    bootstrapInFlight = api
      .get<BootstrapResponse>("/bootstrap")
      .then((res) => res.data)
      .finally(() => {
        bootstrapInFlight = null;
      });
  }
  return bootstrapInFlight;
}

// Loads the signed-in student's workspace data into Zustand stores once on mount
export function WorkspaceHydrator() {
  const hydrated = useIsWorkspaceHydrated();
  const userActions = useUserActions();
  const threadsActions = useThreadsActions();
  const skillsActions = useSkillsActions();
  const modelsActions = useModelsActions();
  const templatesActions = useTemplatesActions();
  const assignmentsActions = useAssignmentsActions();
  const { setTheme } = useTheme();

  useEffect(() => {
    if (hydrated) return;
    let active = true;

    fetchBootstrapOnce()
      .then((data) => {
        if (!active) return;
        userActions.workspaceHydrated(data.user, data.settings);
        threadsActions.threadsLoaded(data.chats);
        skillsActions.skillsLoaded(data.skills);
        modelsActions.modelsLoaded(data.models, data.settings.defaultModelId);
        templatesActions.templatesLoaded(data.templates);
        assignmentsActions.assignmentsLoaded(data.assignments);
        if (data.settings.theme) {
          setTheme(data.settings.theme);
        }
      })
      .catch(() => {
        // 401 redirects via axios interceptor
      });

    return () => {
      active = false;
    };
  }, [
    hydrated,
    userActions,
    threadsActions,
    skillsActions,
    modelsActions,
    templatesActions,
    assignmentsActions,
    setTheme,
  ]);

  return (
    <>
      <ShareDialog />
      <ExportDialog />
    </>
  );
}

function ShareDialog() {
  const shareUrl = useShareUrl();
  const shareTitle = useShareTitle();
  const { shareDialogClosed } = useUIActions();
  const [copied, setCopied] = useState(false);

  const fullUrl =
    typeof window !== "undefined" && shareUrl
      ? `${window.location.origin}${shareUrl}`
      : (shareUrl ?? "");

  const copyLink = async () => {
    if (!fullUrl) return;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  };

  return (
    <Dialog
      open={Boolean(shareUrl)}
      onOpenChange={(open) => {
        if (!open) shareDialogClosed();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="gap-4 rounded-lg border border-border bg-card p-5 sm:max-w-[460px]"
      >
        <DialogHeader className="flex-row items-start justify-between gap-2 text-left">
          <div>
            <DialogTitle className="text-base font-medium">
              Share {shareTitle || "link"}
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Anyone with this link can view a read-only copy.
            </DialogDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            onClick={shareDialogClosed}
            aria-label="Close"
          >
            <XIcon className="size-4" strokeWidth={1.75} />
          </Button>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <Input readOnly value={fullUrl} className="h-9 text-xs" />
          <Button
            onClick={copyLink}
            className="h-9 shrink-0 gap-1.5 rounded-full px-3.5 text-xs"
          >
            {copied ? (
              <>
                <CheckIcon className="size-3.5" strokeWidth={1.75} />
                Copied
              </>
            ) : (
              <>
                <CopyIcon className="size-3.5" strokeWidth={1.75} />
                Copy
              </>
            )}
          </Button>
        </div>

        {shareUrl && (
          <div className="flex justify-end">
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Open public preview
              <ExternalLinkIcon className="size-3.5" strokeWidth={1.75} />
            </a>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
