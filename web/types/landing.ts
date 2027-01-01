// Jobs in the "Six jobs" section
export type JobId =
  "chat" | "quizzes" | "writing" | "templates" | "score" | "skills";

// Tabs over the laptop in the editor section
export type EditorTab = "chat" | "write" | "templates";

export type BillingPeriod = "monthly" | "yearly";

// Apps StudyBot is compared with
export type ComparedApp = "chatApp" | "quizApp" | "wordProcessor";

// Features that can carry a "Coming soon" label on the landing page
export type LandingFeature =
  | "files"
  | "quizzes"
  | "writing"
  | "templates"
  | "score"
  | "skills"
  | "export"
  | "paidPlans";

export type WallpaperName = "violet" | "teal" | "crimson" | "forest" | "amber";
