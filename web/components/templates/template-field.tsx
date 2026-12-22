"use client";

import {
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { TemplateFieldNode } from "@/lib/editor/document-schema";
import { cn } from "@/lib/utils";
import {
  useSelectedFieldKey,
  useTemplateEditorActions,
  useTemplateFieldLabel,
} from "@/zustand/stores/template-editor-store";

// A field in the text, shown with its label
function TemplateFieldChip({ node }: ReactNodeViewProps) {
  const key = String(node.attrs.key);
  const label = useTemplateFieldLabel(key);
  const isSelected = useSelectedFieldKey() === key;
  const { fieldSelected } = useTemplateEditorActions();
  return (
    <NodeViewWrapper
      as="span"
      data-template-field={key}
      className={cn("tiptap-template-field", isSelected && "is-selected")}
      onClick={() => fieldSelected(key)}
    >
      {label}
    </NodeViewWrapper>
  );
}

export const TemplateFieldChips = TemplateFieldNode.extend({
  addNodeView() {
    return ReactNodeViewRenderer(TemplateFieldChip);
  },
});
