import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import axios from "axios";
import { api } from "@/lib/api-client";

// Adding pictures to a document and moving them around in it.

type PictureEvents = {
  onStart: () => void;
  onEnd: (error?: string) => void;
};

// Widest picture that is inserted at its own size, in pixels
const MAX_START_WIDTH = 480;

const isPicture = (file: File) => file.type.startsWith("image/");

const pictureFiles = (data: DataTransfer | null | undefined) =>
  Array.from(data?.files ?? []).filter(isPicture);

function errorText(err: unknown): string {
  const message = axios.isAxiosError(err)
    ? err.response?.data?.error?.message
    : undefined;
  return typeof message === "string"
    ? message
    : "The picture could not be added.";
}

// Uploads pictures and puts them after the block the position is in
export async function addPictures(
  editor: Editor,
  files: File[],
  events: PictureEvents,
  at?: number,
) {
  for (const file of files) {
    events.onStart();
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await api.post<{
        image: { src: string; width: number; height: number };
      }>("/files/images", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (!editor.isDestroyed) {
        const { doc, selection } = editor.state;
        const $pos = doc.resolve(
          Math.min(at ?? selection.from, doc.content.size),
        );
        const block = $pos.depth ? $pos.node(1) : null;
        // An empty line makes way for the picture
        const isEmptyLine =
          block?.type.name === "paragraph" && !block.childCount;
        const after = $pos.depth ? $pos.after(1) : $pos.pos;
        editor
          .chain()
          .focus()
          .insertContentAt(
            isEmptyLine ? { from: $pos.before(1), to: after } : after,
            {
              type: "image",
              attrs: {
                src: data.image.src,
                alt: file.name.replace(/\.[^.]+$/, ""),
                width: Math.min(MAX_START_WIDTH, data.image.width),
              },
            },
          )
          .scrollIntoView()
          .run();
      }
      events.onEnd();
    } catch (err) {
      events.onEnd(errorText(err));
    }
  }
}

// Swaps the block at this position with the one above or below it
export function moveBlock(editor: Editor, pos: number, step: -1 | 1): boolean {
  const { doc, tr } = editor.state;
  const $pos = doc.resolve(pos);
  const index = $pos.index();
  const node = $pos.parent.maybeChild(index);
  const other = $pos.parent.maybeChild(index + step);
  if (!node || !other) return false;
  const to = step < 0 ? pos - other.nodeSize : pos + other.nodeSize;
  tr.delete(pos, pos + node.nodeSize).insert(to, node);
  tr.setSelection(NodeSelection.create(tr.doc, to)).scrollIntoView();
  editor.view.dispatch(tr);
  return true;
}

// Pictures pasted or dropped from the computer
export const PictureFiles = Extension.create<PictureEvents>({
  name: "pictureFiles",
  addOptions() {
    return { onStart: () => {}, onEnd: () => {} };
  },
  addProseMirrorPlugins() {
    const { editor, options } = this;
    return [
      new Plugin({
        props: {
          handlePaste(_view, event) {
            const files = pictureFiles(event.clipboardData);
            // Copied text can carry a picture of itself; the text is what was meant
            if (!files.length || event.clipboardData?.getData("text/plain"))
              return false;
            void addPictures(editor as Editor, files, options);
            return true;
          },
          handleDrop(view, event, _slice, moved) {
            const files = moved ? [] : pictureFiles(event.dataTransfer);
            if (!files.length) return false;
            event.preventDefault();
            const place = view.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            });
            void addPictures(editor as Editor, files, options, place?.pos);
            return true;
          },
        },
      }),
    ];
  },
});
