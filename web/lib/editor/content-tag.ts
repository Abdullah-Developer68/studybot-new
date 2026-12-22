// Template tags that mark where the text of the assignment goes
export const CONTENT_TAGS = ["content", "body", "assignment"] as const;

export function isContentTag(key: string): boolean {
  return (CONTENT_TAGS as readonly string[]).includes(key.toLowerCase());
}
