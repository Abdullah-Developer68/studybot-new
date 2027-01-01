# StudyBot — Feature List

Every feature StudyBot offers, taken from the FigCraft designs (`studybot-light`, `studybot-dark` and the landing page) and checked against the code in `web/`.

Status key:

- **Built**: works in the app today.
- **Designed**: has screens in FigCraft, not built yet.
- **Planned**: agreed feature with no design yet.

All screens are designed for desktop, tablet and phone, in light and dark.

---

## 1. Chat (AI study assistant)

| Feature | Status |
| --- | --- |
| Chat history in the sidebar, grouped by Today, Previous 7 days and month | Built |
| Search chats | Built |
| New chat screen with greeting, starter cards (Summarise a lecture, Explain a concept, Quiz me, Outline an essay) and a "can make mistakes" note | Built |
| Collapsible sidebar (icon rail on desktop, sheet/drawer on tablet and phone) | Built |
| Chat menu: Rename, Pin to top, Share, Delete (⌘⌫) | Built |
| File attachments (PDF, Word and others) shown as cards on the message | Built |
| Replies with tables; Copy, Good response and Regenerate actions | Built |
| Reply meta line: model, number of sources, "Humanized" | Built |
| Web search toggle in the input | Built |
| Context window meter (e.g. 18%) | Built |
| Share button and course tag (e.g. BIO 210) in the chat header | Built |
| Code answers: syntax highlighting, file name, Copy, the fix marked, REPL check | Designed |
| Quiz mode: interactive multiple-choice questions, instant checking, "See answer", explanations, progress (X of 10 answered, Y correct) | Designed |
| Make a whole assignment from chat, based on a referenced template (see below) | Planned |

### Make an assignment from chat (Planned)

The user can ask for an assignment in the chat, and StudyBot writes the whole thing there, without opening the assignment editor.

The designs only hint at this so far: the "Outline an essay" starter card, the "Essay outline: causes of WWI" chat in the sidebar, and the "Turn into APA essay outline" follow-up on the landing page. No screen shows it yet.

#### Flow

1. In the chat input, the user references a template: one of the built-in templates or one of their personal templates from the template editor.
2. The referenced template shows in the message, the same way a picked skill does.
3. The user tells the AI to create an assignment based on that template, adding the topic, course, word count and any files (slides, notes, readings).
4. The AI writes the whole assignment in that template's format (title page, headings, citation style, header and footer), filling in the template's fields from the prompt and the user's profile.

| Feature | Status |
| --- | --- |
| Reference a template in the chat input | Planned |
| Create an assignment from a referenced template | Planned |

To decide before designing:

1. How a template is referenced: its own trigger (e.g. `@`), a section in the `/` menu, or a button in the input.
2. What happens to required template fields the prompt doesn't cover: the AI asks for them, or fills them from the profile.
3. How the result appears in the chat: a document card with a preview, or the full text in the reply.
4. Whether the AI detection scan and humanizer run on their own or from actions on the reply.
5. Opening the result in the assignment editor, and whether it shows up in All assignments.
6. Exporting to Word or PDF straight from the chat.

## 2. Model picker

| Feature | Status |
| --- | --- |
| Models: GPT-6 Luna, Claude Sonnet 5.5, Claude Opus 5.5, Gemini 3.8 Flash, Gemini 3.5 Flash-Lite, DeepSeek V4, Grok 5 | Built |
| Search models, Favourites, filters for Images, Reasoning and Web | Built |
| Credit cost per model (£ / ££ / £££) with a "best for" line | Built |
| Top models locked to Max, with an upgrade banner | Built |
| Popover on desktop, bottom sheet on phone | Built |

## 3. Skills (saved prompts used with `/`)

| Feature | Status |
| --- | --- |
| Type `/` to open the skills menu; use ↑ ↓ ↵ esc | Built |
| Menu opens upwards when the chat already has messages | Built |
| Starter skills: /revise, /cite, /tutor, /labcheck, /feedback | Built |
| Create skill: name, /command and instructions (dialog on desktop, drawer on phone) | Built |
| Newly saved skill shown in the menu with a "New" badge | Built |
| Picked skill shown as a removable label in the input | Built |
| The skill used shown inside the sent message | Designed |

## 4. Assignment editor (Write)

| Feature | Status |
| --- | --- |
| Recent assignments list with search and New assignment | Designed |
| Rich text editor: font, size, styles, word count against the limit, Saved indicator | Designed |
| Insert menu: heading, text, field, image, header and footer, table, page break | Designed |
| Image settings: replace, crop, placement, alignment, text wrap, size, alt text | Designed |
| Header and footer: left, centre and right slots, page numbers, different first page, different odd and even pages | Designed |
| Edit with AI for the whole document or the selected paragraph | Designed |
| AI detection scan: overall Human / Mixed / AI score and a score for each paragraph | Designed |
| Humanizer: tone, strength, keep citations and quotes, rewrite or ignore each flagged passage | Designed |
| Export as Word (.docx) or PDF | Designed |
| Share and export (tablet) | Designed |

## 5. All assignments

| Feature | Status |
| --- | --- |
| Table with course, template, AI score, word count, status and last edited | Designed |
| Filters by status (In progress, Drafts, Submitted) and course; sorting and pages | Designed |

## 6. Templates

| Feature | Status |
| --- | --- |
| Library of 12 built-in templates (APA 7th, MLA 9th, IMRaD lab report, Harvard business report, Chicago, reflective journal, research proposal, cover pages and more) | Designed |
| Categories (Essays, Lab reports, Reports, Cover pages), sorting, tags, default template | Designed |
| "How templates work" guide | Designed |
| Add a template: create new or upload DOCX, MD or PDF (uploads are converted to Markdown) | Designed |

## 7. Template editor

A full editor on the website where users build their own personal templates from scratch, or edit one they uploaded. Their templates sit next to the built-in ones and can be used for any assignment.

The editor edits Markdown files: every template is stored as a `.md` file. Uploaded DOCX and PDF templates are converted to Markdown when they open in the editor, and `.md` uploads open as they are.

| Feature | Status |
| --- | --- |
| Create a personal template from a blank page | Designed |
| Templates are Markdown (`.md`) files; DOCX and PDF uploads are converted to Markdown | Planned |
| Your templates next to the built-in ones; Preview and Save | Designed |
| Fields that fill in on their own (e.g. Paper title from the assignment title), required fields, Add field | Designed |
| Page setup (paper size, margins, line spacing), header and footer | Designed |
| Add blocks with `/`; images that can be swapped each time the template is used | Designed |
| AI: "Describe the template you want" for new templates, "Ask AI to edit this template" | Designed |
| AI scan, with messages for templates that have no fixed wording to check | Designed |

## 8. Settings

| Feature | Status |
| --- | --- |
| Tabs: General, AI & humanizer, Templates & export, Plan & billing, Notifications, Privacy & data | Designed |
| Profile: photo, full name, verified email | Designed |
| Appearance: Light, Dark or System; compact sidebar | Designed |
| Plan summary: renewal date, credits used, Manage plan | Designed |
| Sign out and Delete account | Designed |

## 9. Pricing

> Plan names, prices, credits and rollover below are out of date. The current plans are Free, Lite ($10), Pro ($20) and Ultra ($100), see [models-spec.md](models-spec.md#2-plan-tiers--credit-distribution). The other limits in this table have not been decided for the new plans.

| | Free (£0) | Pro (£5.59/mo, yearly) | Max (£11.99/mo, yearly) |
| --- | --- | --- | --- |
| Credits per month | 200 | 2,000 | 6,000 |
| Files per chat | 1 | Up to 10 | Unlimited |
| Templates | APA and MLA | All 12 + 5 custom | Unlimited custom |
| Humanizer | — | Balanced | All strengths |
| Word and PDF exports | 3 / month | Unlimited | Unlimited |
| Credit rollover | — | 1 month | 3 months |
| Priority support | — | — | ✓ |
| Every model | — | — | ✓ |

Other pricing details (all Designed):

- AI detection score and web search with citations are part of the plan comparison.
- Monthly or yearly billing (yearly saves 20%).
- Prices include VAT (open to anyone; no student verification required).
- Switching plans is prorated to the day.
- Invoices link.

## 10. Across the app

| Feature | Status |
| --- | --- |
| Light and dark mode | Built |
| Layouts for desktop, tablet and phone | Built |
| No training on student work, zero data retention, auto-saved versions | Claimed on the landing page only; no screens yet |
