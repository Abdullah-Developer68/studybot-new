import "server-only";
import { count, eq, isNull } from "drizzle-orm";
import { db } from "@/drizzle";
import {
  aiScans,
  assignments,
  chats,
  creditLedger,
  messages,
  modelCapabilities,
  models,
  quizQuestions,
  quizzes,
  templateFields,
  templates,
  userFavouriteModels,
  userSettings,
  users,
} from "@/drizzle/schema";
import type { AssignmentDoc } from "@/types/assignment";
import type { TemplateCategory, TemplateFieldSource } from "@/types/template";

const SEED_MODELS = [
  {
    id: "gpt-6-luna",
    provider: "openai",
    name: "GPT-6 Luna",
    description: "Balanced default for study help and essays",
    openrouterId: "openrouter/free",
    costTier: 2,
    minPlan: "free" as const,
    capabilities: ["images", "reasoning", "web"],
    defaultFav: true,
  },
  {
    id: "claude-sonnet-5-5",
    provider: "anthropic",
    name: "Claude Sonnet 5.5",
    description: "Careful writing, coding and long feedback",
    openrouterId: "nvidia/nemotron-3.5-super-vl:free",
    costTier: 2,
    minPlan: "free" as const,
    capabilities: ["images", "reasoning"],
    defaultFav: true,
  },
  {
    id: "claude-opus-5-5",
    provider: "anthropic",
    name: "Claude Opus 5.5",
    description: "Deepest reasoning for dissertations and research",
    openrouterId: "nvidia/nemotron-3-ultra-550b-a55b:free",
    costTier: 3,
    minPlan: "max" as const,
    capabilities: ["images", "reasoning"],
    defaultFav: true,
  },
  {
    id: "gemini-3-8-flash",
    provider: "gemini",
    name: "Gemini 3.8 Flash",
    description: "Reads long PDFs and full slide decks fast",
    openrouterId: "nvidia/nemotron-3.5-lightning:free",
    costTier: 1,
    minPlan: "free" as const,
    capabilities: ["images", "reasoning", "web"],
    defaultFav: true,
  },
  {
    id: "gemini-3-5-flash-lite",
    provider: "gemini",
    name: "Gemini 3.5 Flash-Lite",
    description: "Quick answers at the lowest credit cost",
    openrouterId: "nvidia/nemotron-3.5-lightning:free",
    costTier: 1,
    minPlan: "free" as const,
    capabilities: ["images"],
    defaultFav: false,
  },
  {
    id: "deepseek-v4",
    provider: "deepseek",
    name: "DeepSeek V4",
    description: "Strong at maths and step-by-step working",
    openrouterId: "nvidia/nemotron-3.5-lightning:free",
    costTier: 1,
    minPlan: "free" as const,
    capabilities: ["reasoning"],
    defaultFav: true,
  },
  {
    id: "grok-5",
    provider: "grok",
    name: "Grok 5",
    description: "Live web knowledge for current-events essays",
    openrouterId: "openrouter/free",
    costTier: 3,
    minPlan: "max" as const,
    capabilities: ["web"],
    defaultFav: true,
  },
];

type BuiltinTemplateSeed = {
  name: string;
  description: string;
  category: TemplateCategory;
  starred?: boolean;
  usageCount: number;
  markdown: string;
  fields: Array<{
    key: string;
    label: string;
    fillFrom: TemplateFieldSource;
    required: boolean;
  }>;
};

const BUILTIN_TEMPLATES: BuiltinTemplateSeed[] = [
  {
    name: "APA 7th — Student essay",
    description: "Title page, running head, Times 12 pt, double spaced.",
    category: "essay",
    starred: true,
    usageCount: 42,
    markdown:
      "# {{paper_title}}\n\n{{student_name}}\n{{university}}\n{{course}}\n{{instructor}}\n{{due_date}}\n\n## Introduction\nIntroduce the central topic, context, and clear thesis statement.\n\n## Literature & Analysis\nDevelop your argument with APA 7th in-text citations (Author, Year).\n\n## Conclusion\nSynthesise your findings and restate the thesis in fresh words.\n\n## References\nList every cited source alphabetically with hanging indents.",
    fields: [
      {
        key: "paper_title",
        label: "Paper title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      {
        key: "university",
        label: "University",
        fillFrom: "university",
        required: false,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      {
        key: "instructor",
        label: "Instructor",
        fillFrom: "instructor",
        required: false,
      },
      {
        key: "due_date",
        label: "Due date",
        fillFrom: "due_date",
        required: false,
      },
    ],
  },
  {
    name: "MLA 9th — Literature essay",
    description: "Header block, surname page numbers, Works Cited.",
    category: "essay",
    starred: true,
    usageCount: 31,
    markdown:
      "{{student_name}}\n{{instructor}}\n{{course}}\n{{due_date}}\n\n# {{paper_title}}\n\n## Opening Argument\nFrame the literary text, author, and analytical thesis.\n\n## Close Reading\nSupport claims with short embedded quotations and page citations.\n\n## Works Cited\nAlphabetical entries formatted to MLA 9th guidelines.",
    fields: [
      {
        key: "paper_title",
        label: "Essay title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      {
        key: "instructor",
        label: "Instructor",
        fillFrom: "instructor",
        required: false,
      },
      { key: "due_date", label: "Date", fillFrom: "due_date", required: false },
    ],
  },
  {
    name: "Lab report — IMRaD",
    description: "Abstract, methods, results tables and figure captions.",
    category: "lab_report",
    starred: true,
    usageCount: 28,
    markdown:
      "# {{paper_title}}\n\n## Abstract\nConcise summary of aim, method, key numerical findings, and conclusion.\n\n## Introduction\nBackground theory, hypothesis, and experimental objectives.\n\n## Methods\nMaterials, apparatus, controls, and reproducible procedure with SI units.\n\n## Results\nObserved data, uncertainty bounds, and statistical summary.\n\n## Discussion\nInterpret results, evaluate error sources, and compare with literature.",
    fields: [
      {
        key: "paper_title",
        label: "Experiment title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      {
        key: "course",
        label: "Course code",
        fillFrom: "course",
        required: true,
      },
      {
        key: "instructor",
        label: "Lab supervisor",
        fillFrom: "instructor",
        required: false,
      },
      {
        key: "due_date",
        label: "Lab date",
        fillFrom: "due_date",
        required: false,
      },
      {
        key: "lab_partner",
        label: "Lab partner",
        fillFrom: "custom",
        required: false,
      },
      { key: "module", label: "Module", fillFrom: "custom", required: false },
      {
        key: "apparatus",
        label: "Apparatus",
        fillFrom: "custom",
        required: false,
      },
      {
        key: "university",
        label: "Department",
        fillFrom: "university",
        required: false,
      },
    ],
  },
  {
    name: "Lab report — Short practical",
    description: "Aim, method and results on a single page.",
    category: "lab_report",
    usageCount: 19,
    markdown:
      "# {{paper_title}}\n\n## Aim\nState what the practical measures or verifies.\n\n## Method\nBrief step-by-step summary of key measurements.\n\n## Results & Conclusion\nPresent final values, units, and brief evaluation.",
    fields: [
      {
        key: "paper_title",
        label: "Practical title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      { key: "due_date", label: "Date", fillFrom: "due_date", required: false },
    ],
  },
  {
    name: "Harvard — Business report",
    description: "Cover sheet, executive summary, numbered sections.",
    category: "report",
    usageCount: 24,
    markdown:
      "# {{paper_title}}\n\n## 1. Executive Summary\nHigh-level overview of the business problem, methodology, and recommendations.\n\n## 2. Market Analysis\nEvaluate quantitative trends and competitive positioning.\n\n## 3. Recommendations\nPrioritised, actionable steps with risk mitigation.\n\n## 4. Reference List\nHarvard-formatted references.",
    fields: [
      {
        key: "paper_title",
        label: "Report title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Author",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Module", fillFrom: "course", required: true },
      {
        key: "university",
        label: "Business school",
        fillFrom: "university",
        required: false,
      },
      {
        key: "instructor",
        label: "Tutor",
        fillFrom: "instructor",
        required: false,
      },
      {
        key: "due_date",
        label: "Submission date",
        fillFrom: "due_date",
        required: false,
      },
      {
        key: "client",
        label: "Organisation",
        fillFrom: "custom",
        required: false,
      },
      {
        key: "word_count",
        label: "Word count",
        fillFrom: "custom",
        required: false,
      },
    ],
  },
  {
    name: "Chicago — History essay",
    description: "Footnotes, bibliography and a separate title page.",
    category: "essay",
    usageCount: 16,
    markdown:
      "# {{paper_title}}\n\n## Historical Context\nEstablish primary source context and historiography.\n\n## Primary Source Analysis\nExamine evidence critically with numbered Chicago notes.\n\n## Conclusion\nWeigh short- and long-term causes.\n\n## Bibliography\nPrimary and secondary sources separated.",
    fields: [
      {
        key: "paper_title",
        label: "Paper title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      {
        key: "instructor",
        label: "Lecturer",
        fillFrom: "instructor",
        required: false,
      },
      { key: "due_date", label: "Date", fillFrom: "due_date", required: false },
    ],
  },
  {
    name: "Reflective journal",
    description: "Dated entries with guiding prompts and a summary.",
    category: "essay",
    usageCount: 14,
    markdown:
      "# {{paper_title}}\n\n## Description\nWhat happened during the seminar, placement, or reading?\n\n## Reflection & Evaluation\nWhat worked well and what challenged your assumptions?\n\n## Action Plan\nHow will this shape your approach next week?",
    fields: [
      {
        key: "paper_title",
        label: "Journal title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      {
        key: "due_date",
        label: "Week / Date",
        fillFrom: "due_date",
        required: false,
      },
    ],
  },
  {
    name: "Cover page — Minimal",
    description: "Title, name, course and date on a clean cover.",
    category: "cover_page",
    usageCount: 12,
    markdown: "# {{paper_title}}\n\n{{student_name}}\n{{course}}\n{{due_date}}",
    fields: [
      {
        key: "paper_title",
        label: "Title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      { key: "due_date", label: "Date", fillFrom: "due_date", required: false },
    ],
  },
  {
    name: "Cover page — University crest",
    description: "Formal title page with department, tutor and student ID.",
    category: "cover_page",
    usageCount: 11,
    markdown:
      "# {{paper_title}}\n\n{{university}}\n{{course}}\nSubmitted by {{student_name}}\nInstructor: {{instructor}}\n{{due_date}}",
    fields: [
      {
        key: "paper_title",
        label: "Paper title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      {
        key: "university",
        label: "University",
        fillFrom: "university",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      {
        key: "instructor",
        label: "Instructor",
        fillFrom: "instructor",
        required: false,
      },
      { key: "due_date", label: "Date", fillFrom: "due_date", required: false },
    ],
  },
  {
    name: "Research proposal",
    description: "Research question, methodology, timeline and ethics.",
    category: "report",
    usageCount: 10,
    markdown:
      "# {{paper_title}}\n\n## Research Question\nDefine the gap in existing scholarship.\n\n## Proposed Methodology\nData collection, sample size, and analytical strategy.\n\n## Timeline & Ethics\nMilestones and ethical review considerations.",
    fields: [
      {
        key: "paper_title",
        label: "Proposal title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Researcher",
        fillFrom: "student_name",
        required: true,
      },
      {
        key: "course",
        label: "Department",
        fillFrom: "course",
        required: true,
      },
      {
        key: "instructor",
        label: "Supervisor",
        fillFrom: "instructor",
        required: false,
      },
      {
        key: "due_date",
        label: "Submission date",
        fillFrom: "due_date",
        required: false,
      },
    ],
  },
  {
    name: "Literature review",
    description: "Thematic synthesis of peer-reviewed studies.",
    category: "essay",
    usageCount: 9,
    markdown:
      "# {{paper_title}}\n\n## Scope & Search Strategy\nExplain databases, inclusion criteria, and date range.\n\n## Key Themes\nGroup and contrast major findings across studies.\n\n## Research Gaps\nIdentify unresolved debates for future work.",
    fields: [
      {
        key: "paper_title",
        label: "Review title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      { key: "due_date", label: "Date", fillFrom: "due_date", required: false },
    ],
  },
  {
    name: "Lab report — Data analysis",
    description: "Statistical tests, error propagation and plots.",
    category: "lab_report",
    usageCount: 8,
    markdown:
      "# {{paper_title}}\n\n## Dataset Overview\nDescribe variables, units, and sample count.\n\n## Statistical Analysis\nReport p-values, confidence intervals, and model fit.\n\n## Interpretation\nConnect statistical findings to physical theory.",
    fields: [
      {
        key: "paper_title",
        label: "Analysis title",
        fillFrom: "assignment_title",
        required: true,
      },
      {
        key: "student_name",
        label: "Student name",
        fillFrom: "student_name",
        required: true,
      },
      { key: "course", label: "Course", fillFrom: "course", required: true },
      { key: "due_date", label: "Date", fillFrom: "due_date", required: false },
    ],
  },
];

let systemSeeded = false;

// Ensures global models and built-in templates exist in Postgres
export async function ensureSystemSeeded() {
  if (systemSeeded) return;

  const [{ value: modelCount }] = await db
    .select({ value: count() })
    .from(models);

  if (modelCount === 0) {
    for (const m of SEED_MODELS) {
      await db
        .insert(models)
        .values({
          id: m.id,
          provider: m.provider,
          name: m.name,
          description: m.description,
          openrouterId: m.openrouterId,
          costTier: m.costTier,
          minPlan: m.minPlan,
          isEnabled: true,
        })
        .onConflictDoNothing();

      for (const cap of m.capabilities) {
        await db
          .insert(modelCapabilities)
          .values({ modelId: m.id, capability: cap })
          .onConflictDoNothing();
      }
    }
  }

  const [{ value: tplCount }] = await db
    .select({ value: count() })
    .from(templates)
    .where(isNull(templates.userId));

  if (tplCount === 0) {
    for (const tpl of BUILTIN_TEMPLATES) {
      const [inserted] = await db
        .insert(templates)
        .values({
          userId: null,
          name: tpl.name,
          description: tpl.description,
          category: tpl.category,
          body: { markdown: tpl.markdown },
          pageSetup: {
            paper: "A4",
            margins: "2.54 cm",
            lineSpacing: "Double",
            font: "Times New Roman",
            fontSize: 12,
            headerLeft: "",
            headerRight: "1",
            footerLeft: "",
            footerRight: "",
          },
          starred: tpl.starred ?? false,
          usageCount: tpl.usageCount,
        })
        .returning({ id: templates.id });

      if (inserted) {
        for (let i = 0; i < tpl.fields.length; i++) {
          const f = tpl.fields[i];
          await db
            .insert(templateFields)
            .values({
              templateId: inserted.id,
              key: f.key,
              label: f.label,
              fillFrom: f.fillFrom,
              required: f.required,
              position: i,
            })
            .onConflictDoNothing();
        }
      }
    }
  }

  systemSeeded = true;
}

const seededUsers = new Set<string>();

// Seeds realistic starter chats, quiz, assignments, and favourites for a newly initialized user
export async function ensureUserWorkspaceSeeded(userId: string) {
  if (seededUsers.has(userId)) return;
  await ensureSystemSeeded();

  const existingChats = await db
    .select({ id: chats.id })
    .from(chats)
    .where(eq(chats.userId, userId))
    .limit(1);

  const existingAssignments = await db
    .select({ id: assignments.id })
    .from(assignments)
    .where(eq(assignments.userId, userId))
    .limit(1);

  // Ensure favourite models exist
  const existingFavs = await db
    .select({ modelId: userFavouriteModels.modelId })
    .from(userFavouriteModels)
    .where(eq(userFavouriteModels.userId, userId))
    .limit(1);

  if (existingFavs.length === 0) {
    const defaultFavIds = SEED_MODELS.filter((m) => m.defaultFav).map(
      (m) => m.id,
    );
    await db
      .insert(userFavouriteModels)
      .values(defaultFavIds.map((modelId) => ({ userId, modelId })))
      .onConflictDoNothing();
  }

  // Ensure user_settings row exists with default APA template
  const builtinTemplates = await db
    .select({ id: templates.id, name: templates.name })
    .from(templates)
    .where(isNull(templates.userId));
  const apaTemplate = builtinTemplates.find((t) => t.name.startsWith("APA"));
  const mlaTemplate = builtinTemplates.find((t) => t.name.startsWith("MLA"));
  const labTemplate = builtinTemplates.find((t) =>
    t.name.startsWith("Lab report — IMRaD"),
  );
  const harvardTemplate = builtinTemplates.find((t) =>
    t.name.startsWith("Harvard"),
  );

  await db
    .insert(userSettings)
    .values({
      userId,
      defaultModelId: "gpt-6-luna",
      defaultTemplateId: apaTemplate?.id ?? null,
    })
    .onConflictDoNothing();

  if (existingChats.length === 0) {
    // 1. Mitosis vs meiosis chat
    const [chat1] = await db
      .insert(chats)
      .values({
        userId,
        title: "Mitosis vs meiosis, key differences",
        course: "BIO 210",
      })
      .returning();

    if (chat1) {
      await db.insert(messages).values([
        {
          chatId: chat1.id,
          role: "user",
          parts: [
            {
              type: "text",
              text: "Using my lecture slides, compare mitosis and meiosis. Keep it short enough to revise from before Thursday's quiz.",
            },
          ],
        },
        {
          chatId: chat1.id,
          role: "assistant",
          modelId: "gpt-6-luna",
          humanized: true,
          parts: [
            {
              type: "text",
              text: "Both divide a cell's nucleus, but they serve different jobs. **Mitosis** makes identical body cells for growth and repair; **meiosis** makes genetically unique gametes for sexual reproduction.\n\n| Feature | Mitosis | Meiosis |\n| --- | --- | --- |\n| Divisions | One | Two (I and II) |\n| Daughter cells | 2, diploid (2n) | 4, haploid (n) |\n| Crossing over | No | Yes, prophase I |\n\nQuiz tip: if a question mentions *homologous pairs separating*, it's meiosis I. Sister chromatids separating happens in mitosis and meiosis II.",
            },
          ],
        },
      ]);
    }

    // 2. Binary search code chat
    const [chat2] = await db
      .insert(chats)
      .values({
        userId,
        title: "Binary search in Python, explained",
        course: "COMP 120",
      })
      .returning();

    if (chat2) {
      await db.insert(messages).values([
        {
          chatId: chat2.id,
          role: "user",
          parts: [
            {
              type: "text",
              text: "My binary search hangs forever when the target is bigger than the middle item, e.g. `binary_search([2, 5, 8, 12], 12)`. What's wrong?",
            },
          ],
        },
        {
          chatId: chat2.id,
          role: "assistant",
          modelId: "claude-sonnet-5-5",
          parts: [
            {
              type: "text",
              text: 'The loop never shrinks when `items[mid] < target`: setting `low = mid` leaves `mid` in the search range, so the same index is checked again forever. Move past it with `low = mid + 1`:\n\n```python\ndef binary_search(items: list[int], target: int) -> int:\n    """Return the index of target in a sorted list, or -1."""\n    low, high = 0, len(items) - 1\n\n    while low <= high:\n        mid = (low + high) // 2\n        if items[mid] == target:\n            return mid\n        elif items[mid] < target:\n            low = mid + 1  # fix: was low = mid\n        else:\n            high = mid - 1\n\n    return -1\n```\n\nEach pass now removes at least one item, so the loop is guaranteed to end.',
            },
          ],
        },
      ]);
    }

    // 3. Interactive quiz chat
    const [chat3] = await db
      .insert(chats)
      .values({
        userId,
        title: "Quiz: mitosis and meiosis",
        course: "BIO 210",
      })
      .returning();

    if (chat3) {
      await db.insert(messages).values({
        chatId: chat3.id,
        role: "user",
        parts: [
          {
            type: "text",
            text: "Quiz me on mitosis and meiosis for my BIO 210 midterm. 4 multiple-choice questions please.",
          },
        ],
      });

      const [quizMsg] = await db
        .insert(messages)
        .values({
          chatId: chat3.id,
          role: "assistant",
          modelId: "claude-sonnet-5-5",
          parts: [
            {
              type: "text",
              text: "Here's a 4-question quiz on cell division. Answer in any order: pick an option to check it, or use **See answer** if you're stuck.",
            },
          ],
        })
        .returning();

      if (quizMsg) {
        const [quiz] = await db
          .insert(quizzes)
          .values({
            messageId: quizMsg.id,
            title: "Mitosis and meiosis",
            questionCount: 4,
          })
          .returning();

        if (quiz) {
          await db.insert(quizQuestions).values([
            {
              quizId: quiz.id,
              position: 1,
              prompt:
                "How many daughter cells does meiosis produce from one parent cell?",
              options: ["Two", "Four", "Eight", "One"],
              correctIndex: 1,
              explanation:
                "Meiosis has two rounds of division (meiosis I and II), so one diploid cell ends up as four haploid cells.",
            },
            {
              quizId: quiz.id,
              position: 2,
              prompt:
                "In which phase of mitosis do sister chromatids separate?",
              options: ["Prophase", "Metaphase", "Anaphase", "Telophase"],
              correctIndex: 2,
              explanation:
                "During anaphase, spindle fibres shorten and pull sister chromatids apart toward opposite poles of the cell.",
            },
            {
              quizId: quiz.id,
              position: 3,
              prompt:
                "Crossing over between homologous chromosomes happens during...",
              options: [
                "Prophase I",
                "Metaphase II",
                "Anaphase I",
                "Telophase II",
              ],
              correctIndex: 0,
              explanation:
                "Homologous chromosomes pair up (synapsis) and swap segments at chiasmata during prophase I, creating new allele combinations.",
            },
            {
              quizId: quiz.id,
              position: 4,
              prompt:
                "A human body cell has 46 chromosomes. How many does each gamete have?",
              options: ["46", "92", "23", "12"],
              correctIndex: 2,
              explanation:
                "Gametes are haploid (n), carrying half the diploid (2n = 46) chromosome number, which is 23.",
            },
          ]);
        }
      }
    }
  }

  if (existingAssignments.length === 0) {
    const [userRow] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const authorName = userRow?.name ?? "Sara Malik";

    const wwiDoc: AssignmentDoc = {
      font: "Source Serif 4",
      fontSize: 11,
      lineSpacing: "double",
      metaLine: `${authorName} · HIST 102: Modern Europe · Dr. A. Rahman · 14 November 2026`,
      blocks: [
        {
          id: "b1",
          type: "title",
          text: "A Continent Primed: The Long and Short Causes of the First World War",
        },
        {
          id: "b2",
          type: "paragraph",
          text: "When Gavrilo Princip fired on Archduke Franz Ferdinand in Sarajevo on 28 June 1914, he lit a fuse that Europe had spent four decades laying. The assassination was not the cause of the war so much as the moment its many causes became impossible to contain. This essay argues that alliance commitments, militarism and imperial rivalry made a general war likely, and that the July Crisis made it certain.",
        },
        {
          id: "b3",
          type: "heading",
          text: "Alliances that narrowed every choice",
        },
        {
          id: "b4",
          type: "paragraph",
          text: 'By 1907 the Triple Entente faced the Triple Alliance across a continent where every border dispute carried a promise of support. These agreements were meant to deter conflict, yet they also transformed a regional quarrel into a continental one within days. Germany\'s "blank cheque" to Austria-Hungary on 5 July shows how a guarantee could encourage risk rather than restrain it.',
        },
        {
          id: "b5",
          type: "heading",
          text: "Railways, timetables and the logic of speed",
        },
        {
          id: "b6",
          type: "paragraph",
          text: "Military planning added its own momentum. The Schlieffen Plan assumed France had to be defeated within six weeks, so Russian mobilisation left German generals feeling they could not wait.",
        },
      ],
    };

    const [wwi] = await db
      .insert(assignments)
      .values({
        userId,
        templateId: apaTemplate?.id ?? null,
        title: "Causes of the First World War",
        course: "HIST 102",
        fileFormat: "docx",
        doc: wwiDoc,
        status: "in_progress",
        aiScore: 14,
        wordTarget: 1500,
        fieldValues: {
          paper_title: "Causes of the First World War",
          student_name: authorName,
          course: "HIST 102",
          instructor: "Dr. A. Rahman",
        },
      })
      .returning();

    if (wwi) {
      await db.insert(aiScans).values({
        assignmentId: wwi.id,
        provider: "sapling",
        aiPct: 14,
        mixedPct: 8,
        humanPct: 78,
        verdict: "Likely human",
        textWords: 171,
        aiWords: 24,
        feedback: "Likely human (14% AI, 8% mixed, 78% human)",
        flaggedSentences: [
          {
            sentence:
              "The assassination was not the cause of the war so much as the moment its many causes became impossible to contain.",
            score: 92,
          },
          {
            sentence:
              "These agreements were meant to deter conflict, yet they also transformed a regional quarrel into a continental one within days.",
            score: 48,
          },
        ],
        sentences: [
          {
            sentence:
              "When Gavrilo Princip fired on Archduke Franz Ferdinand in Sarajevo on 28 June 1914, he lit a fuse that Europe had spent four decades laying.",
            score: 8,
          },
          {
            sentence:
              "The assassination was not the cause of the war so much as the moment its many causes became impossible to contain.",
            score: 92,
          },
          {
            sentence:
              "These agreements were meant to deter conflict, yet they also transformed a regional quarrel into a continental one within days.",
            score: 48,
          },
          {
            sentence:
              "Military planning added its own momentum. The Schlieffen Plan assumed France had to be defeated within six weeks, so Russian mobilisation left German generals feeling they could not wait.",
            score: 6,
          },
        ],
      });
    }

    const otherAssignments: Array<{
      title: string;
      course: string;
      templateId: string | null;
      fileFormat: string;
      status: "draft" | "in_progress" | "submitted";
      aiScore: number;
      wordTarget: number;
      body: string;
    }> = [
      {
        title: "Enzyme kinetics lab report",
        course: "BIO 210",
        templateId: labTemplate?.id ?? null,
        fileFormat: "docx",
        status: "draft",
        aiScore: 38,
        wordTarget: 2000,
        body: "This practical measured catalase reaction velocity across five hydrogen peroxide concentrations at 25°C. Initial rates followed Michaelis-Menten saturation kinetics with an estimated Km of 14.2 mM.",
      },
      {
        title: "Ambition and guilt in Macbeth",
        course: "ENG 140",
        templateId: mlaTemplate?.id ?? null,
        fileFormat: "pdf",
        status: "submitted",
        aiScore: 9,
        wordTarget: 1800,
        body: "Shakespeare structures Macbeth's moral collapse around the widening gap between spoken ambition and physical horror. From the phantom dagger to Lady Macbeth's sleepwalking, guilt takes tangible form on stage.",
      },
      {
        title: "Market equilibrium memo",
        course: "ECON 101",
        templateId: harvardTemplate?.id ?? null,
        fileFormat: "docx",
        status: "submitted",
        aiScore: 6,
        wordTarget: 1200,
        body: "An inward supply shift caused by higher energy input costs raises equilibrium price while lowering equilibrium quantity. Price elasticity of demand determines how much of the cost burden falls on consumers.",
      },
      {
        title: "Reflective journal, week 7",
        course: "EDU 220",
        templateId: apaTemplate?.id ?? null,
        fileFormat: "docx",
        status: "submitted",
        aiScore: 4,
        wordTarget: 800,
        body: "Leading the small-group seminar pushed me to pause longer after asking open questions. Allowing five full seconds of silence noticeably increased contributions from quieter peers.",
      },
    ];

    for (const item of otherAssignments) {
      await db.insert(assignments).values({
        userId,
        templateId: item.templateId,
        title: item.title,
        course: item.course,
        fileFormat: item.fileFormat,
        status: item.status,
        aiScore: item.aiScore,
        wordTarget: item.wordTarget,
        doc: {
          font: "Source Serif 4",
          fontSize: 11,
          lineSpacing: "double",
          metaLine: `${authorName} · ${item.course} · 2026`,
          blocks: [
            { id: crypto.randomUUID(), type: "title", text: item.title },
            { id: crypto.randomUUID(), type: "paragraph", text: item.body },
          ],
        } satisfies AssignmentDoc,
      });
    }
  }

  // Ensure initial credit ledger entry exists
  const existingLedger = await db
    .select({ id: creditLedger.id })
    .from(creditLedger)
    .where(eq(creditLedger.userId, userId))
    .limit(1);

  if (existingLedger.length === 0) {
    await db.insert(creditLedger).values({
      userId,
      delta: 2000,
      reason: "monthly_grant",
    });
  }

  seededUsers.add(userId);
}
