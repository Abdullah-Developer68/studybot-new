# Workspace Layout and Chat Routes Spec

How the app moves from one `ChatScreen` component to real routes, with the sidebar in a shared layout so it stays mounted while the student moves between chats and screens.

**Status:** Draft for review. Nothing here is built yet.

## Summary

- **Problem:** `app/page.tsx` renders `ChatScreen`, and `ChatScreen` draws the sidebar itself. Every new screen built the same way would rebuild the sidebar on each navigation, losing its scroll position, open menus and other local state. The open chat also lives only in Zustand, so refresh, the back button and links to a chat do not work.
- **Fix:** Add a `(workspace)` route group. Its `layout.tsx` draws the sidebar and the main panel once, and each page only fills in the panel.
- **Routes:** `/chat` is a new chat, and `/chat/[chatId]` is a saved chat. For now `/` redirects to `/chat`.
- **Open chat:** Read from the URL instead of `threads-store.activeThreadId`.
- **Sidebar mode toggle:** Chat, Write and Templates become links, and the active mode comes from the URL.
- **No visual change.** Every screen looks the same as now on desktop, tablet and phone, in light and dark mode.

---

## 1. Scope and key decisions

### 1.1 Scope

- **In scope:**
  - The `(workspace)` route group and its layout.
  - The two chat routes.
  - Splitting `ChatScreen` into pages.
  - Moving the open chat from Zustand to the URL.
  - Turning the sidebar's mode toggle and chat list into links.
  - Placeholder pages for Write and Templates (see open question 3).
  - Updating `chat-ui-spec.md` and `auth-spec.md` to match.
- **Out of scope:**
  - The landing page and its `(marketing)` group.
  - Auth: `proxy.ts`, the `requireSession()` check in the layout and the auth pages, all covered by `auth-spec.md`.
  - The real Write (assignments), Templates and Settings screens.
  - Loading chats from the database. Chats keep using the sample data in `components/chat/data.ts`.

### 1.2 Decisions

| Topic | Decision |
| --- | --- |
| Route group name | `(workspace)`. `auth-spec.md` currently says `(app)`, which looks like a second `app` folder. This spec renames it there too (open question 1). |
| New chat URL | `/chat` |
| Saved chat URL | `/chat/[chatId]` |
| `/` for now | Redirects to `/chat` until the landing page exists (open question 2) |
| Source of truth for the open chat | The URL (`chatId` param), not Zustand |
| How components read the open chat | A `useActiveChatId()` hook wrapping `useParams()`, so no prop drilling (open question 4) |
| What the layout holds | The sidebar and the main panel frame. Headers stay in each page, because each screen's header is different. |
| Unknown chat ID | `/chat/does-not-exist` shows the 404 page |

---

## 2. Routes and files

### 2.1 Route tree

```text
web/app/
├── layout.tsx                    # Root layout: html, body, fonts, ThemeProvider, TooltipProvider (unchanged)
├── page.tsx                      # redirect("/chat") until the landing page exists
└── (workspace)/
    ├── layout.tsx                # Sidebar + main panel, shared by every screen below
    ├── chat/
    │   ├── page.tsx              # /chat: new chat (greeting, input, suggestions)
    │   └── [chatId]/
    │       └── page.tsx          # /chat/t1: saved chat
    ├── assignments/page.tsx      # /assignments: placeholder for Write mode
    └── templates/page.tsx        # /templates: placeholder for Templates mode
```

`(workspace)` is a route group. The brackets keep the folder name out of the URL, so `app/(workspace)/chat/page.tsx` is served at `/chat` ([Next.js docs](https://nextjs.org/docs/app/api-reference/file-conventions/route-groups)). The root `app/layout.tsx` stays the only root layout, so moving between `/` and the workspace is a normal in-app navigation, not a full reload.

### 2.2 What each file renders

- **`(workspace)/layout.tsx`** (Server Component). Takes over the outer markup from `ChatScreen`:
  ```tsx
  <div className="flex h-dvh overflow-hidden bg-background">
    <AppSidebar />
    <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card sm:my-2 sm:mr-2 sm:rounded-lg sm:border sm:border-border">
      {children}
    </main>
  </div>
  ```
- **`chat/page.tsx`**: `<ChatHeader />` and `<NewChat />`.
- **`chat/[chatId]/page.tsx`**: `<ChatHeader />` and `<Conversation />`. It checks the ID on the server (section 4.2).
- **`assignments/page.tsx` and `templates/page.tsx`**: a header with the phone menu button and the screen name, plus a short "Coming soon" message. They let us check that the sidebar stays mounted across screens.
- **`app/page.tsx`**: `redirect("/chat")`.

### 2.3 Component moves

| Now | After |
| --- | --- |
| `components/chat/chat-screen.tsx` (`ChatScreen`, `Conversation`, `SampleAnswer`, `NewChat`) | Deleted. `ChatScreen`'s outer markup moves to `(workspace)/layout.tsx`. |
| `Conversation` and `SampleAnswer` | `components/chat/conversation/conversation.tsx` |
| `NewChat` | `components/chat/new-chat/new-chat.tsx` |
| `ChatHeader` | Unchanged, rendered by both chat pages |
| `AppSidebar` | Rendered once, by `(workspace)/layout.tsx` |

The `key={activeThreadId}` that `ChatScreen` used to reset scrolling is no longer needed. A different `chatId` is a different route, so Next.js mounts a fresh page.

---

## 3. Navigation in the sidebar

| Control | Now | After |
| --- | --- | --- |
| Chat list item (`threads.tsx`) | `button` → `threadSelected(id)` | `next/link` to `/chat/{id}`. Still calls `sheetClosed()` on click so the phone/tablet sheet closes. Active when `useActiveChatId() === id`. |
| New chat button | `button` → `newChatStarted()` | `next/link` to `/chat`, still closes the sheet |
| Mode toggle (Chat, Write, Templates) | `ToggleGroup` bound to `ui-store.sidebarMode`. Switching changes nothing else today. | Links to `/chat`, `/assignments` and `/templates`. The selected item comes from `usePathname()`: `/chat*` → Chat, `/assignments*` → Write, `/templates*` → Templates. |
| Account button, collapse button, search, theme toggle | Unchanged | Unchanged |

Links use `next/link`, so routes are prefetched and navigation stays in the app. The mode toggle keeps its current look; only what it does changes. It needs to stay keyboard-friendly, either as links styled like the toggle or as `ToggleGroupItem asChild` wrapping each `Link`.

---

## 4. State changes

### 4.1 Zustand stores

| Store | Change |
| --- | --- |
| `threads-store` | Remove `activeThreadId`, `threadSelected` and `newChatStarted`. Keep `groups`, `searchQuery`, `searchQueryChanged`, `useThreadTitle`, `useHasThreads` and `useVisibleThreadGroups`. `useIsThreadActive` and `useActiveThreadTitle` become hooks that combine `useActiveChatId()` with the store. |
| `conversation-store` | `useActiveConversation()` reads `useActiveChatId()` instead of `useActiveThreadId()` |
| `ui-store` | Remove `sidebarMode` and `sidebarModeChanged`. Keep `isSidebarCollapsed` and `isSheetOpen`. |
| `types/ui.ts` | Keep `SidebarMode`; the toggle still uses it to map paths to modes |

Sidebar collapse, the sheet and the search text stay in Zustand. They also survive navigation now, because the sidebar is never unmounted.

### 4.2 Reading the open chat

- **New hook, `web/hooks/use-active-chat-id.ts`:**
  ```ts
  // Open chat ID from the URL, or null on /chat and non-chat screens
  export function useActiveChatId() {
    const { chatId } = useParams<{ chatId?: string }>();
    return chatId ?? null;
  }
  ```
- **Checking the ID:** `chat/[chatId]/page.tsx` awaits `params` and calls `notFound()` when the ID isn't in the sample thread list. Later, a database lookup scoped to the signed-in user replaces this check. `notFound()` only works on the server, which is why the check is in the page and not in a client component.
- **`cacheComponents` is on.** Without `generateStaticParams`, `params` counts as request-time data, so reading it must sit inside `<Suspense>` ([Next.js docs](https://nextjs.org/docs/app/api-reference/file-conventions/dynamic-routes)). The page puts the check and the `Conversation` inside a `<Suspense>` boundary. The fallback is the chat panel with an empty message area, so the header and sidebar don't jump.

---

## 5. What the student should notice

| Action | Before | After |
| --- | --- | --- |
| Click a chat in the sidebar | Messages change, URL stays `/` | URL becomes `/chat/t2`. The sidebar doesn't flicker, and its scroll position and search text stay. |
| Refresh on a chat | Opens the default chat (`t1`) | Reopens the same chat |
| Browser back and forward | Leaves the app | Moves between previously opened chats and screens |
| Click New chat | New-chat view, URL stays `/` | URL becomes `/chat` |
| Switch to Write or Templates | Only the toggle changes | Goes to `/assignments` or `/templates`. The sidebar stays mounted and the toggle shows the right mode. |
| Open `/chat/unknown` | Not possible | 404 page |
| Open `/` | Chat | Redirects to `/chat` |
| On phone or tablet, pick a chat from the sheet | Sheet closes | Same: sheet closes and the chat opens |

---

## 6. Acceptance criteria

1. Moving between `/chat`, `/chat/[chatId]`, `/assignments` and `/templates` never remounts `AppSidebar`. Checked by keeping the chat list scrolled and the search text typed while navigating, and with React DevTools.
2. Refreshing `/chat/t3` opens that chat, with it highlighted in the sidebar and its title in the header.
3. Back and forward work between chats and between screens.
4. `/chat/abc` shows the 404 page. `/` redirects to `/chat`.
5. The sidebar's mode toggle matches the URL on every route, including after a refresh.
6. No visual changes: desktop, tablet (icon rail and sheet) and phone (sheet from the header), each in light and dark mode, look as they do today.
7. No code reads `activeThreadId`, `threadSelected`, `newChatStarted` or `sidebarMode` any more.
8. `pnpm typecheck`, `pnpm lint` and `pnpm build` pass, and Prettier has been run.

---

## 7. Docs to update in the same change

- **`docs/specs/chat-ui-spec.md`:** update its directory structure, the threads-store and ui-store sections, and the component hierarchy.
- **`docs/specs/auth-spec.md`:** rename `(app)` to `(workspace)`, and move the chat route from `(app)/page.tsx` to `(workspace)/chat/...`. Its redirects to `/` still work through the redirect to `/chat`.

---

## 8. Open questions

1. **Group name.** `(workspace)` (recommended) or keep `auth-spec.md`'s `(app)`? Either works; only the folder name changes.
2. **What lives at `/`?** Recommended: redirect to `/chat` now and the landing page later. The other option is a new chat at `/` and saved chats at `/chat/[chatId]`, as ChatGPT does, but that clashes with putting the landing page at `/` later.
3. **Write and Templates before their screens exist.** Recommended: small placeholder pages, so the toggle works and sidebar persistence can be tested. The other option is to keep those two toggle items doing nothing until the real screens are built.
4. **Reading the chat ID from the URL with a hook.** The state rules say shared data comes from Zustand stores. Here the URL is the source of truth, and `useActiveChatId()` reads it directly in each component, so there's still no prop drilling. Copying the ID into Zustand would mean keeping two copies in sync. Is this exception to the rule acceptable?
