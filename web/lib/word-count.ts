import type { AssignmentDoc } from "@/types/assignment";

const wordsIn = (text: string) => text.match(/\S+/g)?.length ?? 0;

export function countDocWords(doc: AssignmentDoc | null | undefined): number {
  if (!Array.isArray(doc?.blocks)) return 0;
  return doc.blocks.reduce(
    (total, block) =>
      total +
      wordsIn(block.type === "image" ? "" : (block.text ?? "")) +
      (block.rows ?? []).flat().reduce((sum, cell) => sum + wordsIn(cell), 0),
    0,
  );
}
