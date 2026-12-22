"use client";

import { useRef } from "react";
import { type Editor, useEditorState } from "@tiptap/react";
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  ChevronDownIcon,
  FileOutputIcon,
  HeadingIcon,
  ImageIcon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  Loader2Icon,
  PlusIcon,
  Redo2Icon,
  TableIcon,
  UnderlineIcon,
  Undo2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useEditorActions,
  useIsUploadingPicture,
  useOpenEditor,
} from "@/zustand/stores/editor-store";
import { addPictures } from "./pictures";

const ALIGNS = [
  { align: "left", Icon: AlignLeftIcon },
  { align: "center", Icon: AlignCenterIcon },
  { align: "right", Icon: AlignRightIcon },
  { align: "justify", Icon: AlignJustifyIcon },
] as const;

function readState({ editor }: { editor: Editor | null }) {
  if (!editor) return null;
  const level = [1, 2, 3].find((l) => editor.isActive("heading", { level: l }));
  const align =
    ALIGNS.find(({ align }) => editor.isActive({ textAlign: align }))?.align ??
    "left";
  return {
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    isBold: editor.isActive("bold"),
    isItalic: editor.isActive("italic"),
    isUnderline: editor.isActive("underline"),
    isBulletList: editor.isActive("bulletList"),
    isOrderedList: editor.isActive("orderedList"),
    isTable: editor.isActive("table"),
    align,
    block: level
      ? `h${level}`
      : editor.isActive("blockquote")
        ? "quote"
        : "paragraph",
  };
}

function applyBlock(editor: Editor, block: string) {
  const chain = editor.chain().focus();
  if (block === "quote") {
    chain.setParagraph().setBlockquote().run();
    return;
  }
  if (editor.isActive("blockquote")) chain.unsetBlockquote();
  const level = Number(block.slice(1));
  if (level === 1 || level === 2 || level === 3)
    chain.setHeading({ level }).run();
  else chain.setParagraph().run();
}

function ToggleButton({
  label,
  isActive,
  disabled,
  onClick,
  children,
}: {
  label: string;
  isActive?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant={isActive ? "secondary" : "ghost"}
      size="icon"
      className="size-8 [&_svg]:size-3.5"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={isActive}
      title={label}
    >
      {children}
    </Button>
  );
}

const Divider = ({ className = "" }: { className?: string }) => (
  <span className={`mx-1 h-4 w-px bg-border ${className}`} />
);

// Text style, lists and alignment for the open document
export function FormattingTools() {
  const editor = useOpenEditor();
  const state = useEditorState({ editor, selector: readState });
  if (!editor || !state) return null;

  return (
    <>
      <ToggleButton
        label="Undo"
        disabled={!state.canUndo}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2Icon strokeWidth={1.75} />
      </ToggleButton>
      <ToggleButton
        label="Redo"
        disabled={!state.canRedo}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2Icon strokeWidth={1.75} />
      </ToggleButton>
      <Divider />
      <select
        aria-label="Text style"
        value={state.block}
        onChange={(e) => applyBlock(editor, e.target.value)}
        className="h-8 rounded-md bg-transparent px-2 text-xs font-medium outline-none hover:bg-muted"
      >
        <option value="paragraph">Text</option>
        <option value="h1">Title</option>
        <option value="h2">Heading</option>
        <option value="h3">Subheading</option>
        <option value="quote">Quote</option>
      </select>
      <Divider />
      <ToggleButton
        label="Bold"
        isActive={state.isBold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <BoldIcon strokeWidth={2} />
      </ToggleButton>
      <ToggleButton
        label="Italic"
        isActive={state.isItalic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon strokeWidth={2} />
      </ToggleButton>
      <ToggleButton
        label="Underline"
        isActive={state.isUnderline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon strokeWidth={2} />
      </ToggleButton>
      <Divider className="hidden sm:block" />
      <ToggleButton
        label="Bullet list"
        isActive={state.isBulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon strokeWidth={1.75} />
      </ToggleButton>
      <ToggleButton
        label="Numbered list"
        isActive={state.isOrderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon strokeWidth={1.75} />
      </ToggleButton>
      <Divider className="hidden sm:block" />
      {ALIGNS.map(({ align, Icon }) => (
        <ToggleButton
          key={align}
          label={`Align ${align}`}
          isActive={state.align === align}
          onClick={() => editor.chain().focus().setTextAlign(align).run()}
        >
          <Icon strokeWidth={1.75} />
        </ToggleButton>
      ))}
    </>
  );
}

// Things to put into the open document. More items can be added by the screen that uses it.
export function InsertMenu({ children }: { children?: React.ReactNode }) {
  const editor = useOpenEditor();
  const isUploading = useIsUploadingPicture();
  const { pictureUploadStarted, pictureUploadEnded } = useEditorActions();
  const inputRef = useRef<HTMLInputElement>(null);
  const isTable = useEditorState({
    editor,
    selector: ({ editor: e }) => e?.isActive("table") ?? false,
  });
  if (!editor) return null;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        aria-label="Insert pictures"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void addPictures(editor, files, {
            onStart: pictureUploadStarted,
            onEnd: pictureUploadEnded,
          });
        }}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 rounded-md px-2.5 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
          >
            {isUploading ? (
              <Loader2Icon className="size-3.5 animate-spin" />
            ) : (
              <PlusIcon className="size-3.5" strokeWidth={2} />
            )}
            Insert
            <ChevronDownIcon className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-52"
          // The caret stays in the document instead of jumping back to the button
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <DropdownMenuItem onClick={() => inputRef.current?.click()}>
            <ImageIcon className="size-3.5" />
            Picture
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
          >
            <TableIcon className="size-3.5" />
            Table
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContent({
                  type: "heading",
                  attrs: { level: 2 },
                  content: [{ type: "text", text: "New section" }],
                })
                .run()
            }
          >
            <HeadingIcon className="size-3.5" />
            Section heading
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => editor.chain().focus().setPageBreak().run()}
          >
            <FileOutputIcon className="size-3.5" />
            Page break
          </DropdownMenuItem>
          {isTable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => editor.chain().focus().addRowAfter().run()}
              >
                Add table row
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().addColumnAfter().run()}
              >
                Add table column
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().deleteRow().run()}
              >
                Remove row
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().deleteColumn().run()}
              >
                Remove column
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().deleteTable().run()}
              >
                Remove table
              </DropdownMenuItem>
            </>
          )}
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
