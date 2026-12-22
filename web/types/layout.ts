// How an uploaded file looks, saved next to the Markdown made from it. Lengths are in points.

export type TextLook = {
  font?: string;
  size?: number;
  color?: string;
  highlight?: string;
  bold?: boolean;
  italic?: boolean;
  caps?: boolean;
};

export type RunLook = TextLook & { from: number; to: number };

export type CellLook = TextLook &
  Pick<UnitLook, "before" | "after" | "line" | "linePoints"> & {
    fill?: string;
  };

// Look of one unit (paragraph, heading, list item, table, picture) of the uploaded file
export type UnitLook = TextLook & {
  align?: "left" | "center" | "right" | "justify";
  before?: number;
  after?: number;
  // No gap between neighbours of the same style, as Word does in lists
  tight?: boolean;
  // Line height as a multiple of the font's own, or fixed in points
  line?: number;
  linePoints?: number;
  left?: number;
  right?: number;
  firstLine?: number;
  fill?: string;
  // Number or bullet as printed, such as "1.2" or "a)"
  label?: string;
  // The paragraph starts a new page by itself
  pageBreak?: boolean;
  // Characters that look different from the rest of the unit
  runs?: RunLook[];
  // Tables: look per cell in document order, and whether lines are drawn
  cells?: CellLook[][];
  border?: string;
};

export type PageBox = {
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type DocumentLayout = {
  source: "docx" | "pdf";
  page: PageBox;
  // Most common body text look
  body: TextLook & Pick<UnitLook, "line" | "linePoints" | "after">;
  header?: string;
  footer?: string;
  // The Markdown as it was right after the upload; looks[i] belongs to its unit i
  markdown: string;
  looks: UnitLook[];
  // Address in the document of each picture found in the file
  images: Record<string, string>;
  // The same for the Word copy made of a PDF
  wordImages?: Record<string, string>;
};

// Kinds of text that each have one usual look on a page
export type StyledKind =
  "heading1" | "heading2" | "heading3" | "paragraph" | "listItem" | "quote";

// What the editor needs to show a page the way its export will look
export type PageStyle = {
  page: PageBox;
  looks: Record<StyledKind, UnitLook>;
  header?: string;
  footer?: string;
};

// Kept with an uploaded template
export type TemplateLayout = {
  style: PageStyle;
  // Address in documents of each picture found in the template
  images?: Record<string, string>;
};
