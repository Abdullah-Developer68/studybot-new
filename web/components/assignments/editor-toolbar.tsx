"use client";

import {
  EyeIcon,
  Loader2Icon,
  PanelTopIcon,
  PencilIcon,
  ScanSearchIcon,
  SparklesIcon,
} from "lucide-react";
import {
  FormattingTools,
  InsertMenu,
} from "@/components/editor/formatting-toolbar";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import type { AiScanResult, AssignmentDoc } from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentsActions,
  useEditorRightPanel,
  useIsAiFloatOpen,
  useIsPreviewOpen,
  useIsScanning,
} from "@/zustand/stores/assignments-store";
import { useUserActions } from "@/zustand/stores/user-store";
import { LayoutMenu } from "./layout-menu";
import { useSaveNow } from "./use-assignment-saving";

export const DOC_FONTS = [
  "Times New Roman",
  "Arial",
  "Calibri",
  "Cambria",
  "Georgia",
  "Source Serif 4",
];
export const DOC_SIZES = [10, 11, 12, 13, 14, 16];
const SPACINGS: Array<[AssignmentDoc["lineSpacing"], string]> = [
  ["single", "Single"],
  ["1.5", "1.5 lines"],
  ["double", "Double"],
];

const selectClass =
  "h-8 shrink-0 rounded-md bg-transparent px-1.5 text-xs font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";
const optionClass = "bg-popover text-popover-foreground";

// Font, size and spacing of a document that has neither a template nor a file to follow
function DocumentText() {
  const assignment = useActiveAssignment();
  const { docChanged } = useAssignmentsActions();
  if (!assignment || assignment.pageStyle) return null;
  const { doc } = assignment;

  return (
    <>
      <select
        aria-label="Font"
        value={doc.font}
        onChange={(e) => docChanged({ ...doc, font: e.target.value })}
        className={selectClass}
      >
        {[...new Set([...DOC_FONTS, doc.font])].map((font) => (
          <option key={font} value={font} className={optionClass}>
            {font}
          </option>
        ))}
      </select>
      <select
        aria-label="Text size"
        value={doc.fontSize}
        onChange={(e) =>
          docChanged({ ...doc, fontSize: Number(e.target.value) })
        }
        className={selectClass}
      >
        {[...new Set([...DOC_SIZES, doc.fontSize])]
          .sort((a, b) => a - b)
          .map((size) => (
            <option key={size} value={size} className={optionClass}>
              {size} pt
            </option>
          ))}
      </select>
      <select
        aria-label="Line spacing"
        value={doc.lineSpacing}
        onChange={(e) =>
          docChanged({
            ...doc,
            lineSpacing: e.target.value as AssignmentDoc["lineSpacing"],
          })
        }
        className={selectClass}
      >
        {SPACINGS.map(([value, label]) => (
          <option key={value} value={value} className={optionClass}>
            {label}
          </option>
        ))}
      </select>
    </>
  );
}

function PreviewButton() {
  const isPreviewOpen = useIsPreviewOpen();
  const { previewToggled, problemShown } = useAssignmentsActions();
  const saveNow = useSaveNow();

  const toggle = async () => {
    if (isPreviewOpen) {
      previewToggled(false);
      return;
    }
    problemShown(null);
    // The preview is made from the saved document
    if (await saveNow()) previewToggled(true);
  };

  return (
    <Button
      variant={isPreviewOpen ? "secondary" : "ghost"}
      size="sm"
      onClick={toggle}
      className="h-8 shrink-0 gap-1.5 rounded-md px-2.5 text-xs font-medium"
    >
      {isPreviewOpen ? (
        <PencilIcon className="size-3.5" strokeWidth={1.75} />
      ) : (
        <EyeIcon className="size-3.5" strokeWidth={1.75} />
      )}
      {isPreviewOpen ? "Edit" : "Preview"}
    </Button>
  );
}

function ScanButton() {
  const assignment = useActiveAssignment();
  const isScanning = useIsScanning();
  const rightPanel = useEditorRightPanel();
  const actions = useAssignmentsActions();
  const { creditsSpent } = useUserActions();
  const saveNow = useSaveNow();
  if (!assignment) return null;

  const scan = async () => {
    actions.problemShown(null);
    if (!(await saveNow())) return;
    actions.scanStarted();
    try {
      const { data } = await api.post<{ scan: AiScanResult }>(
        `/assignments/${assignment.id}/scan`,
        {},
      );
      actions.scanCompleted(data.scan);
      creditsSpent(2);
    } catch (err) {
      actions.scanFailed();
      actions.problemShown(
        apiErrorMessage(err, "AI scan failed. Please try again."),
      );
    }
  };

  return (
    <Button
      variant={rightPanel === "scan" ? "secondary" : "ghost"}
      size="sm"
      disabled={isScanning}
      onClick={scan}
      className="h-8 shrink-0 gap-1.5 rounded-md px-2.5 text-xs font-medium"
    >
      {isScanning ? (
        <Loader2Icon className="size-3.5 animate-spin" />
      ) : (
        <ScanSearchIcon className="size-3.5" strokeWidth={1.75} />
      )}
      Scan
    </Button>
  );
}

const rowClass =
  "flex items-center gap-1 overflow-x-auto px-2 py-1 [scrollbar-width:none] [&>*]:shrink-0";

// Two rows: what the document looks like and does, then the text itself.
// On a phone each row scrolls sideways.
export function EditorToolbar() {
  const assignment = useActiveAssignment();
  const isPreviewOpen = useIsPreviewOpen();
  const isAiFloatOpen = useIsAiFloatOpen();
  const actions = useAssignmentsActions();
  if (!assignment) return null;

  return (
    <div className="sticky -top-4 z-20 mx-auto mb-4 w-full max-w-[794px] rounded-xl border border-border bg-card/95 shadow-xs backdrop-blur-xs">
      <div className={rowClass}>
        <LayoutMenu />
        {!isPreviewOpen && <DocumentText />}
        <span className="min-w-2 flex-1" />
        <PreviewButton />
        <ScanButton />
        <Button
          variant={isAiFloatOpen ? "secondary" : "ghost"}
          size="sm"
          disabled={isPreviewOpen}
          onClick={() => actions.aiFloatToggled()}
          className="h-8 gap-1.5 rounded-md px-2.5 text-xs font-medium"
        >
          <SparklesIcon className="size-3.5" strokeWidth={1.75} />
          AI
        </Button>
      </div>
      {!isPreviewOpen && (
        <div className={`${rowClass} border-t border-border`}>
          <FormattingTools />
          <span className="min-w-2 flex-1" />
          <InsertMenu>
            {/* Templates and imported files bring their own */}
            {!assignment.pageStyle && (
              <DropdownMenuItem
                onClick={() => actions.headerFooterToggled(true)}
              >
                <PanelTopIcon className="size-3.5" />
                Header and footer
              </DropdownMenuItem>
            )}
          </InsertMenu>
        </div>
      )}
    </div>
  );
}
