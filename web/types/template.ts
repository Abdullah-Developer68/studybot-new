import type { PageStyle } from "./layout";

export type TemplateCategory = "essay" | "lab_report" | "report" | "cover_page";

export type TemplateFieldSource =
  | "assignment_title"
  | "student_name"
  | "university"
  | "course"
  | "instructor"
  | "due_date"
  | "custom";

export type TemplateFieldItem = {
  id: string;
  key: string;
  label: string;
  fillFrom: TemplateFieldSource;
  required: boolean;
  position: number;
};

export type TemplatePageSetup = {
  paper: "A4" | "Letter";
  margins: string;
  lineSpacing: "Single" | "1.5" | "Double";
  font: string;
  fontSize: number;
  headerLeft: string;
  headerRight: string;
  footerLeft: string;
  footerRight: string;
  // Title, name and course on a page of their own; guessed from the description when unset
  coverPage?: boolean;
};

export type TemplateBody = {
  markdown: string;
  // True when an uploaded template marks where the assignment goes with {{content}}
  hasContentSlot?: boolean;
};

export type TemplateItem = {
  id: string;
  userId: string | null;
  name: string;
  description: string | null;
  category: TemplateCategory;
  body: TemplateBody;
  pageSetup: TemplatePageSetup;
  // Made from an uploaded file, which decides its layout
  hasFile: boolean;
  starred: boolean;
  isDefault: boolean;
  usageCount: number;
  fields: TemplateFieldItem[];
  updatedAt: string;
};

export type TemplateDetail = TemplateItem & {
  // Look of an uploaded template's pages; null when the page setup decides
  pageStyle: PageStyle | null;
};
