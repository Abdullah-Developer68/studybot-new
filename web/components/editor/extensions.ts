import type { AnyExtension } from "@tiptap/core";
import CharacterCount from "@tiptap/extension-character-count";
import Placeholder from "@tiptap/extension-placeholder";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { DocImage, documentExtensions } from "@/lib/editor/document-schema";
import { OriginalLook } from "./look-plugin";
import { PictureView } from "./picture-view";
import { PictureFiles } from "./pictures";

const PictureNode = DocImage.extend({
  draggable: true,
  addNodeView() {
    return ReactNodeViewRenderer(PictureView);
  },
});

// The document schema shared with the server, plus what only the screen needs
export function editorExtensions(options: {
  placeholder?: string;
  // Template fields, and the node that shows them
  templateFields?: AnyExtension;
  pictures?: { onStart: () => void; onEnd: (error?: string) => void };
}): AnyExtension[] {
  return [
    ...documentExtensions({
      image: PictureNode,
      templateFields: !!options.templateFields,
      field: options.templateFields,
    }),
    OriginalLook,
    CharacterCount,
    ...(options.placeholder
      ? [Placeholder.configure({ placeholder: options.placeholder })]
      : []),
    ...(options.pictures ? [PictureFiles.configure(options.pictures)] : []),
  ];
}
