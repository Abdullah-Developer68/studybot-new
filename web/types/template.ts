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
};

export type TemplateBody = {
  markdown: string;
};

export type TemplateItem = {
  id: string;
  userId: string | null;
  name: string;
  description: string | null;
  category: TemplateCategory;
  body: TemplateBody;
  pageSetup: TemplatePageSetup;
  starred: boolean;
  isDefault: boolean;
  usageCount: number;
  fields: TemplateFieldItem[];
  sourceFormat?: string | null;
  updatedAt: string;
};
