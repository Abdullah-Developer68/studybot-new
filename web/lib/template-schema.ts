import { z } from "zod";

// Parts of a template as they arrive from the editor

export const templatePageSetupSchema = z.object({
  paper: z.enum(["A4", "Letter"]),
  margins: z.string().max(40),
  lineSpacing: z.enum(["Single", "1.5", "Double"]),
  font: z.string().max(80),
  fontSize: z.number().min(6).max(40),
  headerLeft: z.string().max(200),
  headerRight: z.string().max(200),
  footerLeft: z.string().max(200),
  footerRight: z.string().max(200),
  coverPage: z.boolean().optional(),
});

export const templateFieldsSchema = z.array(
  z.object({
    id: z.string().optional(),
    key: z.string().trim().min(1).max(60),
    label: z.string().trim().min(1).max(80),
    fillFrom: z.enum([
      "assignment_title",
      "student_name",
      "university",
      "course",
      "instructor",
      "due_date",
      "custom",
    ]),
    required: z.boolean(),
    position: z.number().int().min(0),
  }),
);
