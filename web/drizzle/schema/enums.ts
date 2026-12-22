import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);

export const planTierEnum = pgEnum("plan_tier", ["free", "pro", "max"]);

export const billingIntervalEnum = pgEnum("billing_interval", [
  "month",
  "year",
]);

// Matches Polar's SubscriptionStatus
export const subStatusEnum = pgEnum("sub_status", [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
  "trial_ended",
]);

export const creditReasonEnum = pgEnum("credit_reason", [
  "monthly_grant",
  "chat",
  "scan",
  "humanize",
  "rollover",
  "expiry",
  "refund",
]);

export const themeEnum = pgEnum("theme", ["light", "dark", "system"]);

export const messageRoleEnum = pgEnum("message_role", [
  "user",
  "assistant",
  "system",
]);

// New values are only appended so existing rows keep working
export const fileKindEnum = pgEnum("file_kind", [
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "md",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "heic",
  "svg",
  "odt",
  "ods",
  "odp",
  "rtf",
  "csv",
  "txt",
  "html",
  "epub",
  "tex",
  "avif",
  "mp3",
  "wav",
  "m4a",
  "aac",
  "ogg",
  "flac",
  "aiff",
  "mp4",
  "webm",
  "mov",
  "mpeg",
]);

export const parseStatusEnum = pgEnum("parse_status", [
  "pending",
  "ready",
  "failed",
]);

export const templateCategoryEnum = pgEnum("template_category", [
  "essay",
  "lab_report",
  "report",
  "cover_page",
]);

export const fieldSourceEnum = pgEnum("field_source", [
  "assignment_title",
  "student_name",
  "university",
  "course",
  "instructor",
  "due_date",
  "custom",
]);

export const assignmentStatusEnum = pgEnum("assignment_status", [
  "draft",
  "in_progress",
  "submitted",
]);

// Matches ZeroGPT humanizerStrength
export const humanizeStrengthEnum = pgEnum("humanize_strength", [
  "quality",
  "balanced",
  "more_human",
]);

// Matches ZeroGPT humanizerReadability
export const humanizeReadabilityEnum = pgEnum("humanize_readability", [
  "high_school",
  "university",
  "doctorate",
  "journalist",
  "marketing",
]);
