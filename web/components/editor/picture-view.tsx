"use client";

import { useRef, useState } from "react";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ImageOffIcon,
  PanelLeftIcon,
  PanelRightIcon,
  Trash2Icon,
} from "lucide-react";
import type { ImageAlign } from "@/lib/editor/document-schema";
import { cn } from "@/lib/utils";
import { moveBlock } from "./pictures";

const MIN_WIDTH = 40;

const PLACES: Array<{
  align: ImageAlign;
  label: string;
  Icon: typeof AlignLeftIcon;
}> = [
  { align: "left", label: "Left", Icon: AlignLeftIcon },
  { align: "center", label: "Centre", Icon: AlignCenterIcon },
  { align: "right", label: "Right", Icon: AlignRightIcon },
  { align: "wrap-left", label: "Left, text beside it", Icon: PanelLeftIcon },
  { align: "wrap-right", label: "Right, text beside it", Icon: PanelRightIcon },
];

const CORNERS = [
  {
    name: "top left",
    side: -1,
    className: "-top-1.5 -left-1.5 cursor-nwse-resize",
  },
  {
    name: "top right",
    side: 1,
    className: "-top-1.5 -right-1.5 cursor-nesw-resize",
  },
  {
    name: "bottom left",
    side: -1,
    className: "-bottom-1.5 -left-1.5 cursor-nesw-resize",
  },
  {
    name: "bottom right",
    side: 1,
    className: "-right-1.5 -bottom-1.5 cursor-nwse-resize",
  },
];

function ToolButton({
  label,
  isActive,
  onClick,
  children,
}: {
  label: string;
  isActive?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={isActive}
      // Keeps the picture selected while its buttons are used
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex size-8 items-center justify-center rounded-md text-foreground hover:bg-muted [&_svg]:size-4",
        isActive && "bg-muted",
      )}
    >
      {children}
    </button>
  );
}

// A picture in the document: drag it to another place, pull a corner to resize it, or use
// the buttons above it
export function PictureView({
  node,
  selected,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}: ReactNodeViewProps) {
  const { src, alt, width } = node.attrs as {
    src: string;
    alt: string | null;
    width: number | null;
  };
  const align = (node.attrs.align as ImageAlign) ?? "center";
  const [draftWidth, setDraftWidth] = useState<number | null>(null);
  const [isBroken, setIsBroken] = useState(false);
  const boxRef = useRef<HTMLSpanElement>(null);
  const isEditing = selected && editor.isEditable;
  const isElsewhere = /^https?:/i.test(src);

  const startResize = (event: React.PointerEvent, side: number) => {
    event.preventDefault();
    event.stopPropagation();
    const box = boxRef.current;
    if (!box) return;
    const startX = event.clientX;
    const startWidth = box.offsetWidth;
    const room = box.closest(".studybot-tiptap")?.clientWidth ?? 800;
    // A centred picture grows on both sides
    const factor = align === "center" ? 2 : 1;
    let next = startWidth;
    const move = (e: PointerEvent) => {
      const wanted = startWidth + (e.clientX - startX) * side * factor;
      next = Math.round(Math.min(room, Math.max(MIN_WIDTH, wanted)));
      setDraftWidth(next);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      setDraftWidth(null);
      if (next !== startWidth) updateAttributes({ width: next });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const move = (step: -1 | 1) => {
    const pos = getPos();
    if (pos !== undefined) moveBlock(editor, pos, step);
  };

  return (
    <NodeViewWrapper className="doc-picture" data-align={align}>
      <span
        ref={boxRef}
        className={cn(
          "relative inline-block max-w-full align-top",
          isEditing && "outline-2 outline-blue-500",
        )}
        style={{ width: draftWidth ?? width ?? undefined }}
      >
        {isBroken ? (
          <span
            data-drag-handle
            className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded border border-dashed border-neutral-400 bg-neutral-100 p-3 text-center font-sans text-xs text-neutral-600"
          >
            <ImageOffIcon className="size-4" />
            This picture can&apos;t be shown
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt ?? ""}
            data-drag-handle
            draggable
            onError={() => setIsBroken(true)}
            className="block h-auto w-full"
          />
        )}

        {isElsewhere && editor.isEditable && (
          <span className="mt-1 block font-sans text-[11px] leading-snug text-amber-700">
            This picture is on another website and won&apos;t be in the export.
            Save it and insert it as a file.
          </span>
        )}

        {isEditing && (
          <>
            <span
              contentEditable={false}
              className={cn(
                "absolute bottom-full z-20 mb-2.5 flex w-max items-center gap-0.5 rounded-lg border border-border bg-popover p-1 font-sans text-popover-foreground shadow-md",
                align.endsWith("left")
                  ? "left-0"
                  : align.endsWith("right")
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2",
              )}
            >
              {PLACES.map(({ align: place, label, Icon }) => (
                <ToolButton
                  key={place}
                  label={label}
                  isActive={align === place}
                  onClick={() => updateAttributes({ align: place })}
                >
                  <Icon strokeWidth={1.75} />
                </ToolButton>
              ))}
              <span className="mx-0.5 h-5 w-px bg-border" />
              <ToolButton label="Move up" onClick={() => move(-1)}>
                <ArrowUpIcon strokeWidth={1.75} />
              </ToolButton>
              <ToolButton label="Move down" onClick={() => move(1)}>
                <ArrowDownIcon strokeWidth={1.75} />
              </ToolButton>
              <ToolButton label="Remove picture" onClick={() => deleteNode()}>
                <Trash2Icon strokeWidth={1.75} />
              </ToolButton>
            </span>
            {CORNERS.map(({ name, side, className }) => (
              <span
                key={name}
                role="presentation"
                onPointerDown={(e) => startResize(e, side)}
                className={cn(
                  "absolute z-10 size-3 touch-none rounded-full border-2 border-white bg-blue-500 shadow",
                  className,
                )}
              />
            ))}
          </>
        )}
      </span>
    </NodeViewWrapper>
  );
}
