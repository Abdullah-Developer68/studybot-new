"use client";

import type { Editor } from "@tiptap/react";
import { PlusIcon, TextCursorInputIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { hasCoverPage } from "@/lib/export/front-matter";
import { cn } from "@/lib/utils";
import type { TemplateFieldSource, TemplatePageSetup } from "@/types/template";
import { useOpenEditor } from "@/zustand/stores/editor-store";
import {
  useOpenTemplate,
  useSelectedFieldKey,
  useTemplateEditorActions,
} from "@/zustand/stores/template-editor-store";

const FILL_FROM: Array<{ value: TemplateFieldSource; label: string }> = [
  { value: "assignment_title", label: "Assignment title" },
  { value: "student_name", label: "Student name" },
  { value: "university", label: "University" },
  { value: "course", label: "Course" },
  { value: "instructor", label: "Instructor" },
  { value: "due_date", label: "Due date" },
  { value: "custom", label: "Typed at export" },
];

const FONTS = [
  "Times New Roman",
  "Arial",
  "Calibri",
  "Cambria",
  "Georgia",
  "Source Serif 4",
];
const SIZES = [10, 11, 12, 13, 14];
const MARGINS = ["2.54 cm", "2.0 cm", "1.5 cm"];

const selectClass =
  "h-8 w-40 rounded-md border border-input bg-card px-2 text-xs outline-none focus-visible:border-ring";

function Row({
  id,
  label,
  children,
}: {
  id?: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      {children}
    </div>
  );
}

function Switch({
  label,
  isOn,
  onToggle,
}: {
  label: string;
  isOn: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={isOn}
      onClick={onToggle}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors",
        isOn ? "bg-foreground" : "bg-input",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-4 rounded-full bg-card transition-transform",
          isOn && "translate-x-4",
        )}
      />
    </button>
  );
}

function Choice({
  id,
  label,
  value,
  options,
  onPick,
}: {
  id: string;
  label: string;
  value: string;
  options: string[];
  onPick: (value: string) => void;
}) {
  return (
    <Row id={id} label={label}>
      <select
        id={id}
        value={value}
        onChange={(e) => onPick(e.target.value)}
        className={selectClass}
      >
        {[...new Set([...options, value])].map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </Row>
  );
}

const insertField = (editor: Editor, key: string) =>
  editor
    .chain()
    .focus()
    .insertContent({ type: "templateField", attrs: { key } })
    .run();

// Takes a field out of the text everywhere it is used
function deleteField(editor: Editor, key: string) {
  const { tr, doc } = editor.state;
  doc.descendants((node, pos) => {
    if (node.type.name === "templateField" && node.attrs.key === key) {
      const at = tr.mapping.map(pos);
      tr.delete(at, at + node.nodeSize);
    }
  });
  if (tr.docChanged) editor.view.dispatch(tr);
}

function SelectedField() {
  const template = useOpenTemplate();
  const editor = useOpenEditor();
  const selectedKey = useSelectedFieldKey();
  const { fieldChanged, fieldRemoved } = useTemplateEditorActions();
  const field = template?.fields.find((f) => f.key === selectedKey);
  if (!field) return null;

  return (
    <div className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          Selected field
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="size-6 text-muted-foreground hover:text-destructive"
          onClick={() => {
            if (editor) deleteField(editor, field.key);
            fieldRemoved(field.key);
          }}
          aria-label="Remove field"
        >
          <Trash2Icon className="size-3.5" />
        </Button>
      </div>
      <Row id="field-label" label="Label">
        <Input
          id="field-label"
          value={field.label}
          maxLength={80}
          onChange={(e) => fieldChanged(field.key, { label: e.target.value })}
          className="h-8 w-40 text-xs"
        />
      </Row>
      <Row id="field-source" label="Fill from">
        <select
          id="field-source"
          value={field.fillFrom}
          onChange={(e) =>
            fieldChanged(field.key, {
              fillFrom: e.target.value as TemplateFieldSource,
            })
          }
          className={selectClass}
        >
          {FILL_FROM.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Row>
      <Button
        variant="outline"
        size="sm"
        onClick={() => editor && insertField(editor, field.key)}
        className="h-8 gap-1.5 rounded-full text-xs"
      >
        <TextCursorInputIcon className="size-3.5" />
        Put in the text
      </Button>
    </div>
  );
}

function FieldList() {
  const template = useOpenTemplate();
  const editor = useOpenEditor();
  const selectedKey = useSelectedFieldKey();
  const { fieldSelected } = useTemplateEditorActions();
  if (!template) return null;

  const addField = () => {
    if (!editor) return;
    const keys = new Set(template.fields.map((f) => f.key));
    let n = template.fields.length + 1;
    while (keys.has(`field_${n}`)) n += 1;
    // The list follows the text, so the new field shows up in it
    insertField(editor, `field_${n}`);
    fieldSelected(`field_${n}`);
  };

  return (
    <div className="flex flex-col gap-3 p-5">
      <p className="text-xs font-medium text-muted-foreground">Fields</p>
      {template.fields.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {template.fields.map((field) => (
            <button
              key={field.key}
              type="button"
              aria-pressed={field.key === selectedKey}
              onClick={() => fieldSelected(field.key)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                field.key === selectedKey
                  ? "border-blue-500 bg-blue-500/15 text-blue-700 dark:text-blue-300"
                  : "border-transparent bg-blue-500/10 text-blue-600 dark:text-blue-400",
              )}
            >
              {field.label}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Fields are filled in when an assignment is made, such as the
          student&apos;s name.
        </p>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={addField}
        className="h-8 gap-1 rounded-full text-xs"
      >
        <PlusIcon className="size-3.5" />
        Add field at the cursor
      </Button>
    </div>
  );
}

function FileLayoutNote() {
  const template = useOpenTemplate();
  const editor = useOpenEditor();
  return (
    <div className="flex flex-col gap-3 p-5">
      <p className="text-xs font-medium text-muted-foreground">Page setup</p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Paper, margins, fonts, header and footer come from the uploaded file.{" "}
        {template?.body.hasContentSlot
          ? "Assignments go where “Text of the assignment” is."
          : "The cover stays, and assignments take the place of the text after it."}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => editor && insertField(editor, "content")}
        className="h-8 gap-1.5 rounded-full text-xs"
      >
        <TextCursorInputIcon className="size-3.5" />
        Mark where the text goes
      </Button>
    </div>
  );
}

const RUNNING = [
  ["headerLeft", "Header left"],
  ["headerRight", "Header right"],
  ["footerLeft", "Footer left"],
  ["footerRight", "Footer right"],
] as const;

function PageSetup() {
  const template = useOpenTemplate();
  const { pageSetupChanged } = useTemplateEditorActions();
  if (!template) return null;
  const setup = template.pageSetup;

  return (
    <div className="flex flex-col gap-3 p-5">
      <p className="text-xs font-medium text-muted-foreground">Page setup</p>
      <Choice
        id="setup-paper"
        label="Paper"
        value={setup.paper}
        options={["A4", "Letter"]}
        onPick={(v) =>
          pageSetupChanged({ paper: v as TemplatePageSetup["paper"] })
        }
      />
      <Choice
        id="setup-margins"
        label="Margins"
        value={setup.margins}
        options={MARGINS}
        onPick={(margins) => pageSetupChanged({ margins })}
      />
      <Choice
        id="setup-font"
        label="Font"
        value={setup.font}
        options={FONTS}
        onPick={(font) => pageSetupChanged({ font })}
      />
      <Choice
        id="setup-size"
        label="Text size"
        value={String(setup.fontSize)}
        options={SIZES.map(String)}
        onPick={(v) => pageSetupChanged({ fontSize: Number(v) })}
      />
      <Choice
        id="setup-spacing"
        label="Line spacing"
        value={setup.lineSpacing}
        options={["Single", "1.5", "Double"]}
        onPick={(v) =>
          pageSetupChanged({
            lineSpacing: v as TemplatePageSetup["lineSpacing"],
          })
        }
      />
      <Row label="Cover page">
        <Switch
          label="Cover page"
          isOn={hasCoverPage(template)}
          onToggle={() =>
            pageSetupChanged({ coverPage: !hasCoverPage(template) })
          }
        />
      </Row>
      {RUNNING.map(([key, label]) => (
        <Row key={key} id={`setup-${key}`} label={label}>
          <Input
            id={`setup-${key}`}
            value={setup[key]}
            maxLength={200}
            placeholder={key === "headerRight" ? "{page}" : ""}
            onChange={(e) => pageSetupChanged({ [key]: e.target.value })}
            className="h-8 w-40 text-xs"
          />
        </Row>
      ))}
      <p className="text-[11.5px] text-muted-foreground">
        Write {"{page}"} where the page number goes.
      </p>
    </div>
  );
}

// Fields and page setup of the open template
export function TemplateSidebar() {
  const template = useOpenTemplate();
  const { defaultToggled } = useTemplateEditorActions();
  if (!template) return null;
  return (
    <aside className="flex max-h-[45dvh] w-full shrink-0 flex-col border-t border-border bg-card lg:max-h-none lg:w-[300px] lg:border-t-0 lg:border-l">
      <div className="flex min-h-0 flex-1 flex-col divide-y divide-border overflow-y-auto">
        <SelectedField />
        <FieldList />
        {template.hasFile ? <FileLayoutNote /> : <PageSetup />}
      </div>
      <div className="flex items-center justify-between border-t border-border px-5 py-4">
        <span className="text-xs font-medium">Default template</span>
        <Switch
          label="Default template"
          isOn={template.isDefault}
          onToggle={defaultToggled}
        />
      </div>
    </aside>
  );
}
