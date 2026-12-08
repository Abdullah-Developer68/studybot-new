# StudyBot Web — Current Codebase Specification

This document describes the current implementation of the StudyBot web application (`web/`): its stack, directory layout, shared types, Zustand state architecture, UI components, interactive flows, and what is still placeholder data awaiting backend integration.

---

## 1. Tech Stack & Configuration

| Layer | Technology | Notes |
| --- | --- | --- |
| Framework | Next.js `16.4.6` (App Router, Turbopack) | `cacheComponents: true`, `partialPrefetching: true`, `reactCompiler: true` in `web/next.config.ts` |
| UI Runtime | React `19.3.0` + React Compiler (`babel-plugin-react-compiler`) | Automatic memoization enabled; no manual `useMemo`/`useCallback` |
| Styling | Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`) + `tw-animate-css` | Custom design tokens in `web/app/globals.css` |
| UI Primitives | shadcn/ui (`radix-ui`, `vaul`, `cmdk`, `lucide-react`) | Stored in `web/components/ui/` |
| State Management | Zustand `5.1.0` | Domain-split stores in `web/zustand/stores/` |
| Theming | `next-themes` `0.4.6` | Class-based light/dark/system theme |
| Fonts | `Geist` & `Geist_Mono` (`next/font/google`) | Loaded in `web/app/layout.tsx` |

### Installed but Not Yet Wired Up
These packages are in `web/package.json` for upcoming backend/AI features and are not imported yet:
- `ai`, `@ai-sdk/react`, `@openrouter/ai-sdk-provider` (LLM streaming & OpenRouter)
- `streamdown` (streaming markdown rendering for assistant replies)
- `drizzle-orm`, `postgres`, `drizzle-kit` (database layer)
- `zod` (boundary validation for forms, APIs, and AI tools)

---

## 2. Directory Structure

```text
web/
├── app/
│   ├── layout.tsx          # Root HTML shell, Geist fonts, ThemeProvider, TooltipProvider
│   ├── page.tsx            # Entry route: renders <ChatScreen />
│   └── globals.css         # Tailwind v4 setup + light/dark design tokens
├── components/
│   ├── theme-provider.tsx  # Client wrapper around next-themes
│   ├── ui/                 # shadcn/ui primitives (Button, Dialog, Drawer, Sheet, etc.)
│   ├── global/             # App-wide pieces shared by every workspace
│   │   ├── brand.tsx       # StudyBotMark + ProviderLogo
│   │   └── theme-toggle.tsx
│   ├── sidebar/            # Sidebar, icon rail and phone/tablet sheet
│   │   ├── app-sidebar.tsx
│   │   ├── chat-search.tsx
│   │   ├── threads.tsx
│   │   └── thread-menu.tsx
│   └── chat/               # Chat workspace
│       ├── chat-screen.tsx # Puts sidebar, header, conversation / new chat together
│       ├── chat-header.tsx
│       ├── data.ts         # Placeholder data (threads, skills, models, conversation, user)
│       ├── conversation/   # Open chat: messages, file chips, answer table
│       │   └── chat-messages.tsx
│       ├── new-chat/       # Empty state: greeting, suggestions, disclaimer
│       │   └── chat-empty.tsx
│       └── composer/       # Message input and everything it opens
│           ├── chat-input.tsx
│           ├── skills-menu.tsx
│           ├── create-skill-dialog.tsx
│           └── model-selector.tsx
├── hooks/
│   └── use-media-query.ts  # SSR-safe media query & mount hooks
├── lib/
│   └── utils.ts            # Re-exports cn()
├── types/                  # Shared domain types (used in 2+ files)
│   ├── chat.ts
│   ├── model.ts
│   ├── skill.ts
│   ├── ui.ts
│   └── user.ts
├── zustand/stores/         # Domain-split Zustand stores
│   ├── composer-store.ts
│   ├── conversation-store.ts
│   ├── models-store.ts
│   ├── skills-store.ts
│   ├── threads-store.ts
│   ├── ui-store.ts
│   └── user-store.ts
└── public/icons/
    ├── files/              # pdf.svg, word.svg
    └── models/             # Provider SVGs (openai, anthropic, gemini, meta, deepseek, mistral, qwen, grok)
```

---

## 3. Codebase Conventions & Guardrails

The codebase follows the team rules in `.agents/rules/`:

1. **State Management (`state-management.md`)**
   - Shared state lives in small, domain-split Zustand stores.
   - No prop drilling of shared data: components read directly from store hooks.
   - Only structural/UI props are passed (`className`, `children`, placement flags like `inSheet`/`variant`, or list item `id`s where the row reads its own data from the store).
   - Stores are never exported directly; only atomic selector hooks and an `actions` hook are exported.
   - Actions are modeled as domain events (e.g. `threadSelected`, `skillCreated`, `messageSent`) rather than generic setters.
2. **Types (`types.md`)**
   - Types used in a single file stay in that file (e.g. `*Store` types, `SkillDraft`).
   - Types shared across 2+ files live in `web/types/` grouped by domain.
3. **Comments (`comments.md`)**
   - Simple, non-verbose `//` comments focused on the big picture and non-obvious behavior.

---

## 4. Shared Data Models (`web/types/`)

### `web/types/chat.ts`
- `Thread`: `{ id: string; title: string }`
- `ThreadGroup`: `{ label: string; threads: Thread[] }`
- `AttachmentKind`: `"pdf" | "docx" | "xlsx" | "pptx" | "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" | "avif" | "heic"`
- `Attachment`: `{ id: string; name: string; kind: AttachmentKind; meta: string }`
- `Message`: discriminated union
  - User: `{ id: string; role: "user"; text: string; attachments: Attachment[] }`
  - Assistant: `{ id: string; role: "assistant"; meta?: string }`
- `Conversation`: `{ course: string; contextUsed: number; messages: Message[] }`

### `web/types/skill.ts`
- `Skill`: `{ id: string; name: string; description: string; command: string; instructions?: string; isNew?: boolean }`

### `web/types/model.ts`
- `ProviderId`: `"openai" | "anthropic" | "gemini" | "meta" | "deepseek" | "mistral" | "qwen" | "grok"`
- `Provider`: `{ id: ProviderId; name: string }`
- `Capability`: `"images" | "reasoning" | "web"`
- `Model`: `{ id: string; name: string; provider: ProviderId; description: string; cost: 1 | 2 | 3; favourite: boolean; capabilities: Capability[]; locked?: boolean }`
- `PickerFilter`: `"favourites" | ProviderId`

### `web/types/ui.ts`
- `SidebarMode`: `"chat" | "write" | "templates"`

### `web/types/user.ts`
- `User`: `{ name: string; firstName: string; email: string; initials: string; plan: string }`

---

## 5. State Management (`web/zustand/stores/`)

| Store | State | Actions (Events) | Exported Hooks |
| --- | --- | --- | --- |
| `ui-store.ts` | `isSidebarCollapsed`, `isSheetOpen`, `sidebarMode` | `sidebarCollapsed`, `sidebarExpanded`, `sheetOpened`, `sheetClosed`, `sidebarModeChanged` | `useIsSidebarCollapsed`, `useIsSheetOpen`, `useSidebarMode`, `useUIActions`, `useExpandSidebar` |
| `threads-store.ts` | `groups`, `activeThreadId` (`"t1"` initially, `null` for new chat), `searchQuery` | `threadSelected`, `newChatStarted`, `searchQueryChanged` | `useActiveThreadId`, `useIsThreadActive`, `useThreadTitle`, `useActiveThreadTitle`, `useHasThreads`, `useThreadSearchQuery`, `useThreadsActions`, `useVisibleThreadGroups` |
| `conversation-store.ts` | `conversation` (currently `sampleConversation`) | *(read-only placeholder)* | `useMessages`, `useMessage`, `useAttachment`, `useActiveConversation` |
| `composer-store.ts` | `text`, `pickedSkillId`, `isWebSearchOn`, `isSkillsMenuDismissed`, `highlightedOptionId`, `isCreateSkillOpen` | `textChanged`, `optionHighlighted`, `optionChosen`, `skillsMenuDismissed`, `skillRemoved`, `createSkillClosed`, `skillSaved`, `webSearchToggled`, `messageSent` | `useComposerText`, `useIsWebSearchOn`, `useIsCreateSkillOpen`, `useCanSend`, `useComposerActions`, `usePickedSkill`, `useIsSkillsMenuOpen`, `useHighlightedOptionId` |
| `skills-store.ts` | `skills` | `skillCreated` (prepends new skill with `isNew: true`, clears `isNew` on older ones, sets `description` to first line of `instructions`) | `useSkills`, `useSkill`, `useSkillsActions` |
| `models-store.ts` | `models`, `providers`, `selectedModelId` (`"gpt-6-luna"`), `isPickerOpen`, `pickerQuery`, `pickerFilter` | `pickerOpened` (resets search & filter on open), `pickerClosed`, `modelSelected`, `pickerSearched`, `pickerFilterChosen` (clears search) | `useProviders`, `useModel`, `useSelectedModel`, `useIsModelSelected`, `useIsPickerOpen`, `usePickerQuery`, `useIsPickerFilterActive`, `usePickerFilterLabel`, `usePickerHeading`, `useModelsActions`, `useVisibleModels` |
| `user-store.ts` | `user` (placeholder user Sara Malik) | *(read-only placeholder)* | `useUser` |

### Cross-Store Composition
- `useActiveConversation()` (`conversation-store.ts`) reads `useActiveThreadId()` (`threads-store.ts`) and returns `null` when on the new-chat screen.
- `usePickedSkill()` and `useHighlightedOptionId()` (`composer-store.ts`) read from `skills-store.ts`.
- `useExpandSidebar()` (`ui-store.ts`) checks `useMediaQuery("(min-width: 1024px)")` to either un-collapse the desktop sidebar or open the mobile/tablet sheet.

---

## 6. UI Architecture & Responsive Behavior

### Component Hierarchy

```text
RootLayout (ThemeProvider + TooltipProvider)
└── Home -> ChatScreen
    ├── AppSidebar
    │   ├── Desktop Column (<aside>) -> SidebarPanel
    │   ├── SidebarRail (collapsed desktop / tablet icon strip)
    │   └── Sheet (mobile / tablet drawer) -> SidebarPanel (inSheet)
    │       ├── StudyBotMark + CollapseButton / SheetHeaderActions (ThemeToggle + Close)
    │       ├── ModeToggle (Chat / Write / Templates)
    │       ├── ChatSearch
    │       ├── NewChatButton
    │       ├── Threads -> ThreadItem -> ThreadMenu
    │       └── AccountButton
    └── Main Panel (<main>)
        ├── ChatHeader (mobile menu button, title, course badge, ThemeToggle, Share, More)
        └── Active Thread?
            ├── Yes -> Conversation (keyed by activeThreadId to reset scroll)
            │   ├── UserMessage -> FileChip
            │   ├── AssistantMessage -> SampleAnswer (uses AnswerTable) + MessageActions
            │   └── ChatInput
            │       ├── SkillsMenu -> SkillRow -> SkillOption
            │       ├── ModelSelector -> Popover (desktop) / Drawer (phone) -> ModelPicker
            │       ├── ContextMeter
            │       └── CreateSkillDialog -> Dialog (desktop) / Drawer (phone) -> CreateSkillForm
            └── No -> NewChat
                ├── ChatGreeting
                ├── ChatInput (docked bottom on phones, mid-page on desktop)
                ├── ChatSuggestions
                └── ChatDisclaimer
```

### Responsive Breakpoints
- **Desktop (`lg`, `>= 1024px`):** Docked 272px sidebar that collapses into a 60px icon rail. Model selector and Create Skill render as Popover/Dialog. On New Chat, `ChatInput` sits mid-page so `SkillsMenu` opens downward.
- **Tablet (`sm–lg`, `640px–1023px`):** 60px icon rail is shown; clicking rail buttons opens the full sidebar in a left `Sheet`.
- **Phone (`< 640px`, via `useIsMobile()`):** Sidebar is hidden behind the header menu button and opens in a `Sheet`. `ThemeToggle` uses the compact single-icon variant. Model selector and Create Skill render as Vaul bottom `Drawer`s. On New Chat, `ChatInput` is sticky at the bottom so `SkillsMenu` opens upward.

### Key Interactive Flows
1. **Thread Switching & Search:** Typing in `ChatSearch` filters `Threads` in real time and hides empty day groups. Selecting a thread updates `activeThreadId`, closes the mobile sheet if open, and remounts `Conversation` to reset scroll. Draft text, picked skill, and selected model persist across thread switches.
2. **Mode Toggle:** `Chat`, `Write`, and `Templates` share `sidebarMode` in `ui-store.ts`, keeping the full sidebar and collapsed rail in sync. Clicking the already-active mode is ignored so one mode always stays selected.
3. **Slash Skills Menu (`/`):**
   - Typing `/` with no spaces (`/^\/\S*$/`) opens `SkillsMenu` with all of the user's skills. Text after `/` does not filter the list; there is no skill search.
   - `ArrowUp` / `ArrowDown` wraps across `"Create skill"` and all skills; `Enter` selects the highlighted row; `Escape` dismisses the menu until the user types again.
   - Picking a skill clears the slash text and renders a removable skill chip in front of the textarea; `Backspace` on empty input removes the chip.
   - `onMouseDown` prevents default on menu options so textarea focus is preserved while clicking.
4. **Creating a Skill:**
   - Choosing `"Create skill"` opens `CreateSkillDialog` (mounted only while open so form state resets cleanly).
   - The command input is sanitized to lowercase `[a-z0-9-]`.
   - Submitting calls `skillCreated` (prepends the skill with a `"New"` badge) and `skillSaved` (closes the dialog, sets input text to `"/"`, and reopens the menu). An effect in `ChatInput` returns focus to the textarea when the dialog closes.
5. **Model Selector:**
   - Displays an upgrade banner, search input, left provider filter rail (`Favourites` + providers), scrollable model list (name, `£` cost tier 1–3, favourite star, description, capability icons or `Max` lock badge), and capability legend.
   - Reopening resets search/filter on open so the list doesn't jump during the close animation.
   - Picking a provider clears the search query.
6. **File Attachments (`FileChip`):**
   - Renders `/icons/files/pdf.svg` for `pdf` and `/icons/files/word.svg` for `docx`, and Lucide icons (`FileSpreadsheetIcon`, `PresentationIcon`, `ImageIcon`) for `xlsx`, `pptx`, and image extensions.

---

## 7. Hooks & Styling

### `web/hooks/use-media-query.ts`
Uses `useSyncExternalStore` for SSR-safe browser state without hydration mismatches:
- `useMediaQuery(query)`: returns `false` on the server, live `matchMedia` state on the client.
- `useIsMobile()`: `useMediaQuery("(max-width: 639px)")`.
- `useMounted()`: `false` on the server, `true` after client hydration (used by `ThemeToggle` to avoid theme icon hydration mismatch).

### `web/app/globals.css`
Defines light (`:root`) and dark (`.dark`) design tokens sourced from the StudyBot design file, including custom StudyBot tokens:
- `--skill`, `--skill-tint`, `--skill-border` (violet accent for skill chips, badges, and tiles)
- `--faint` (muted subtle icon/text color)

---

## 8. Current Placeholders & Backend Readiness

The UI and client state flows are fully interactive, while backend-connected behavior is currently mocked:

| Area | Current Behavior | What Needs Wiring Later |
| --- | --- | --- |
| Conversations & Messages | Every saved thread shows `sampleConversation` + hardcoded `<SampleAnswer />` | Load messages per thread from DB/API; render assistant replies with `streamdown` |
| Sending Messages | `messageSent()` clears the input and skill chip | Submit to AI SDK / backend, append messages, create thread when on New Chat |
| Models & Capabilities | Hardcoded in `data.ts` | Fetch/map models & capabilities (`images`, `reasoning`, `web`) from OpenRouter |
| Skills | Stored in memory via `skills-store.ts` | Persist user skills to DB; validate `CreateSkillForm` with Zod |
| Sidebar & Header Actions | `Share`, `More options`, `Rename`, `Pin to top`, `Delete chat`, `Add files`, `Upgrade`, `Account`, `MessageActions`, and `ChatSuggestions` are UI-only | Wire event handlers, file upload (restricted by `AttachmentKind`), and auth |
| Store Isolation (Next.js) | Global module-level Zustand stores (safe for static placeholder data) | Switch to Zustand's per-request Context/Provider pattern once real per-user server data is hydrated |
