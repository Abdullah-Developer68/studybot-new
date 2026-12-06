# StudyBot Features

StudyBot is an AI study assistant web app for students. It combines a chat interface for studying with a document editor for writing assignments, checking them for AI detection, and humanizing flagged text. A separate marketing landing page sits outside the main app.

## App shell

- Left sidebar with three mode tabs: **Chat**, **Write** (assignments), and **Templates**. Collapses to an icon rail on tablet and phone.
- Each mode has its own search box (search chats, assignments, or templates) and primary action button (**New chat**, **New assignment**, or **Upload / New template**).
- Account row at the bottom of the sidebar showing avatar, name, email, plan badge (Free, Pro, or Max), and account menu.
- Light and dark theme toggle in every header (also configurable as Light, Dark, or System in Settings).
- Footer disclaimer: "StudyBot can make mistakes. Check important facts against your course materials."
- Responsive layouts for desktop, tablet, and phone in both light and dark themes.

## Chat

- **Empty state:** Greets the student ("What are we studying today, `<name>`?") with four starter cards: Summarise a lecture, Explain a concept, Quiz me, and Outline an essay.
- **History:** Grouped by day (Today, Previous 7 days, and month names), with a "No chats yet" empty state. Per-chat menu supports Rename, Pin to top, Share, and Delete chat.
- **Header:** Displays the chat title, course tag (e.g. `BIO 210`), Share button, and more menu.
- **Composer:** File attachment button (`+`), web Search toggle, model picker, context-usage meter (e.g. `18%`), and send button.
- **Attachments:** Supports PDF, DOCX, XLSX, PPTX, and images, shown as chips on the user message. File count per chat is limited by plan.
- **Assistant replies:** Rich markdown (including tables and syntax-highlighted code blocks), actions to copy, thumbs up, or regenerate, and a metadata line showing the model used, number of web sources, and a "Humanized" flag.
- **Interactive quizzes:** Embedded quiz cards with a title (e.g. "Mitosis and meiosis"), question count, and course tag. Includes an answered/correct progress bar, multiple-choice states (correct, wrong with "Not quite…", and revealed), "See answer", explanations, and pagination.
- **Skills (slash commands):** Typing `/` opens a keyboard-navigable menu with "Create skill" and the user's saved skills (name, description, and command such as `/revise`, `/cite`, `/tutor`, `/labcheck`, `/feedback`). Creating a skill takes a Name, Command, and Instructions. Used skills appear as chips on the message.
- **Creating assignments in chat:** Students can instruct the agent directly in Chat mode to create a full assignment (optionally referencing a template and attaching course materials) without needing to switch to the Write editor.

## Model picker

- Search bar, capability filters, provider rail (OpenAI, Anthropic, Google, Meta, DeepSeek, xAI, and others), and a Favourites filter (star).
- Each model lists its name, credit cost tier (`£`, `££`, or `£££`), short description, and capability icons (Images, Reasoning, Web).
- Some models are locked to the Max plan, with an upsell banner ("Unlock every model with Max").

## Assignments

### Library and sidebar

- Sidebar lists recent assignments with course code and last-edited time.
- Library table shows name, file type (Word or PDF), course, template used, AI score ring (`%`), word count, status (**In progress**, **Draft**, or **Submitted**), last edited time, and a row menu.
- Includes filter tabs with counts (All, In progress, Drafts, Submitted), course filter, sort (Last edited), and pagination.

### Assignment editor

- Header with breadcrumb, autosave status ("Saved"), word count against target (e.g. `1,482 / 1,500`), Share link, and Export.
- Toolbar with undo/redo, text style, font, size, bold/italic/underline, alignment, bullet and numbered lists, AI, Scan, and Insert.
- **Insert menu:** Field, Image (with insert/edit panel), Table, Page break, and Header & footer.
- **Header & footer panel:** Left, centre, and right slots (Text, Image, Field, or Page number), plus toggles for different first page and different odd/even pages, number format, start number, and distance from page edge.
- Template metadata line at the top of the document showing student name, course, lecturer, and date.
- **Edit with AI panel:** Choose scope (whole document or selected paragraph), enter a prompt, and pick a model.
- **Export:** Download as editable Word (`.docx`, preserving styles) or submission-ready PDF, as many times as needed on every plan.

### AI scan

- Highlights the sentences ZeroGPT flags as AI directly in the document.
- Scan panel displays the overall `%` AI score, ZeroGPT's verdict line, change since the last scan (e.g. "Down from 71% AI"), and words scanned. There is no Mixed or Human breakdown; the AI score is the only score shown.
- Lists per-paragraph `%` AI results (worked out from the flagged sentences) with **Rewrite** and **Ignore** actions, plus **Scan again** and **Humanize** buttons.

### Humanizer

- Configure readability (High School, University, Doctorate, Journalist, or Marketing), purpose (e.g. Essay or General Writing), strength (**Quality**, **Balanced**, or **More Human**, depending on plan), and a "Keep citations and quotes" toggle. These are the options ZeroGPT's humanizer accepts; StudyBot handles the citations toggle itself by taking citations and quotes out before humanizing and putting them back after.
- Lists flagged passages with their `%` AI score and checkboxes, with a button to "Humanize N passages".

## Templates

### Gallery and library

- Gallery supports grid and list views, sorting (Recently used, Most used), category tabs with counts (Essays, Lab reports, Reports, Cover pages), a style filter, and a "How templates work" link.
- Template cards show a thumbnail, name (e.g. APA 7th — Student essay, MLA 9th, Lab report — IMRaD, Harvard — Business report, Chicago — History essay, Reflective journal, Research proposal, Cover page — University crest), description, field count, category tag, Default badge, Edit button, and menu.
- Sidebar lists All templates and Assignments (with counts), separating built-in templates from "Your templates" (uploaded or custom).
- **Add a template:** Dialog to create a new template or upload an existing file (DOCX, PDF, or MD) via an upload flow, with a tag menu to categorise it.

### Template editor

- Shares the assignment document toolbar, header and footer areas, and AI and Scan panels.
- Supports placing placeholder fields on the page (Paper title, Student name, University, Course, Instructor, Due date), plus Preview and Save template actions.
- Settings panel configures the selected field (label, fill-from source such as Assignment title, required), manages the field list (Add field), sets page setup (paper size A4, margins, line spacing, header & footer), and marks a template as default.

## Settings

- Sections: **General**, **AI & humanizer**, **Templates & export**, **Plan & billing**, **Notifications**, **Privacy & data**, **Sign out**, and **Delete account**.
- **General** includes:
  - Profile: photo, full name, and verified email (used on exports and title pages).
  - Appearance: Light, Dark, or System theme, and a compact sidebar toggle.
  - Plan summary: renewal date, price, payment card, credits used this month, and a Manage plan link.

## Pricing and billing

Plans are for verified students. Billing supports a monthly/yearly toggle (save 20% yearly), prices include VAT, and plan switching is prorated. Invoices and billing help are available in billing settings. All plans include AI detection scoring and unlimited Word and PDF exports.

| Feature | Free | Pro | Max |
| --- | --- | --- | --- |
| Price | £0 | £5.59/mo yearly (£6.99/mo monthly) | £11.99/mo yearly |
| Monthly credits | 200 | 2,000 | 6,000 |
| Credit rollover | None | 1 month | 3 months |
| Models | Standard | Standard | Every model |
| Files per chat | 1 | Up to 10 | Unlimited |
| Web search with citations | No | Yes | Yes |
| Built-in templates | APA and MLA | All 12 | All 12 |
| Custom templates | None | 5 | Unlimited |
| Humanizer | None | Balanced strength | All strengths (Quality, Balanced, More Human) |
| Support | Standard | Standard | Priority support |

## Entities

| Entity | What it is | Key fields |
| --- | --- | --- |
| User | Student account | name, verified email, photo, theme preference, compact sidebar, plan, favourite models |
| Subscription / Plan | Billing tier and status | tier (Free/Pro/Max), billing cycle (monthly/yearly), renewal date, payment method, invoices |
| Credits | Usage allowance tracking | monthly allowance, used, rollover |
| Chat | Conversation thread | title, pinned, created/updated timestamps, share link |
| Message | Single turn in a chat | role (user/assistant), content, model used, sources, humanized flag, feedback (thumbs), skill used, template referenced |
| Attachment / File | Uploaded or linked file | name, type (pdf/docx/xlsx/pptx/image), size |
| Source | Web citation on a reply | stored inside the assistant message's parts (URL and title), not as its own table |
| Quiz | Interactive study quiz in chat | title, questions |
| Question | Single quiz item | prompt, options, correct answer, explanation |
| Quiz attempt | Student's progress on a quiz | answers, progress, score |
| Skill | Reusable slash command | name, command, instructions, owner |
| Model | Available AI model | provider, name, description, cost tier, capabilities (images/reasoning/web), plan required |
| Assignment | Student document (created in Write mode or from Chat) | title, source chat, template, content, word count (worked out from the content), word target, status (draft/in progress/submitted), field values, last edited, AI score |
| AI scan | ZeroGPT detection check on an assignment | assignment, ZeroGPT result id, overall % AI, words scanned, AI words, verdict, flagged sentences, per-paragraph results (worked out from the flagged sentences when shown), date |
| Humanize run | ZeroGPT humanizer pass on flagged text | readability, purpose, strength, model version, keep citations, passages rewritten |
| Template | Reusable document layout | name, description, category, built-in or custom, source file, fields, page setup, header/footer, default, usage count |
| Template field | Placeholder on a template | label, fill-from source, required |
| Header/footer settings | Page header and footer layout | slots (left/centre/right), different first page, different odd/even, number format, start number, edge distance |
| Share link | Public/shared URL | target (chat or assignment) |
| Notification preferences | Alert settings | user notification options |
| Privacy/data settings | Data control settings | user privacy and data options |

### Relationships

- A **User** has one **Subscription / Plan**, one **Credits** balance, **Notification preferences**, **Privacy/data settings**, and many **Chats**, **Assignments**, **Skills**, **Templates**, and favourite **Models**.
- A **Chat** has many **Messages**, optionally a **Share link**, and can generate **Assignments**.
- A **Message** uses a **Model**, may invoke a **Skill** or reference a **Template**, and can have many **Attachments**, **Sources**, and an embedded **Quiz**.
- A **Quiz** has many **Questions** and **Quiz attempts**.
- An **Assignment** optionally originates from a **Chat**, uses a **Template**, may have a **Share link**, and has many **AI scans** and **Humanize runs**.
- A **Template** has many **Template fields**, one **Header/footer settings** configuration, and optionally an uploaded source **Attachment / File**.
