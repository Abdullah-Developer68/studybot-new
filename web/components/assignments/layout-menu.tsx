"use client";

import Link from "next/link";
import {
  CheckIcon,
  ChevronDownIcon,
  FileIcon,
  LayoutTemplateIcon,
  Loader2Icon,
  UploadIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useActiveAssignment,
  useIsApplyingTemplate,
} from "@/zustand/stores/assignments-store";
import { useTemplates } from "@/zustand/stores/templates-store";
import { useApplyTemplate } from "./use-assignment-saving";

// Picks what the page looks like: the imported file, a template, or neither
export function LayoutMenu() {
  const assignment = useActiveAssignment();
  const templates = useTemplates();
  const isApplying = useIsApplyingTemplate();
  const applyTemplate = useApplyTemplate();
  if (!assignment) return null;

  const { templateId, templateName, importedFrom } = assignment;
  const ownLayout = importedFrom ? "Original file" : "No template";
  // The student's own templates come first
  const sorted = [...templates].sort(
    (a, b) => Number(!!b.userId) - Number(!!a.userId),
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          disabled={isApplying}
          aria-label="Layout"
          className="h-8 max-w-56 shrink-0 gap-1.5 rounded-md px-2.5 text-xs font-medium"
        >
          {isApplying ? (
            <Loader2Icon className="size-3.5 animate-spin" />
          ) : (
            <LayoutTemplateIcon className="size-3.5" strokeWidth={1.75} />
          )}
          <span className="truncate">
            {templateId ? (templateName ?? "Template") : ownLayout}
          </span>
          <ChevronDownIcon className="size-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-[60vh] w-72 overflow-y-auto"
      >
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Layout of the page and the export
        </DropdownMenuLabel>
        <DropdownMenuItem
          onClick={() => templateId && void applyTemplate(null)}
          className="gap-2"
        >
          <FileIcon className="size-3.5" />
          <span className="flex-1">{ownLayout}</span>
          {!templateId && <CheckIcon className="size-3.5" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {sorted.map((template) => (
          <DropdownMenuItem
            key={template.id}
            onClick={() =>
              template.id !== templateId && void applyTemplate(template.id)
            }
            className="gap-2"
          >
            <LayoutTemplateIcon className="size-3.5" />
            <span className="min-w-0 flex-1 truncate">{template.name}</span>
            {template.id === templateId && <CheckIcon className="size-3.5" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="gap-2">
          <Link href="/templates">
            <UploadIcon className="size-3.5" />
            Upload or manage templates
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
