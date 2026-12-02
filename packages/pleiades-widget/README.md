# pleiades-widget

<p>
  <a href="https://www.npmjs.com/package/@shalotts/pleiades-widget"><img alt="npm version" src="https://img.shields.io/npm/v/%40shalotts%2Fpleiades-widget?style=for-the-badge&logo=npm&label=npm"></a>
  <a href="https://jsr.io/@shalotts/pleiades-widget"><img alt="JSR version" src="https://img.shields.io/jsr/v/%40shalotts/pleiades-widget?style=for-the-badge&logo=jsr&label=jsr"></a>
  <a href="https://www.npmjs.com/package/@shalotts/pleiades-widget"><img alt="npm downloads per month" src="https://img.shields.io/npm/dm/%40shalotts%2Fpleiades-widget?style=for-the-badge&label=downloads"></a>
  <a href="LICENSE"><img alt="License: BSD-3-Clause" src="https://img.shields.io/npm/l/%40shalotts%2Fpleiades-widget?style=for-the-badge&label=license"></a>
  <img alt="Bundle size limit: 40 kB brotli" src="https://img.shields.io/badge/size%20limit-40%20kB%20brotli-blue?style=for-the-badge">
  <img alt="TypeScript typings included" src="https://img.shields.io/badge/types-included-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <a href="https://www.jsdelivr.com/package/npm/@shalotts/pleiades-widget"><img alt="jsDelivr hits" src="https://img.shields.io/jsdelivr/npm/hm/%40shalotts%2Fpleiades-widget?style=for-the-badge&logo=jsdelivr&label=jsDelivr&color=orange"></a>
  <a href="https://unpkg.com/@shalotts/pleiades-widget/dist/pleiades-widget.js"><img alt="unpkg" src="https://img.shields.io/badge/unpkg-available-blue?style=for-the-badge&logo=javascript"></a>
  <a href="https://jsr.io/@shalotts/pleiades-widget"><img alt="JSR Score" src="https://jsr.io/badges/@shalotts/pleiades-widget/score" style="height:28px"></a>
</p>

A chat widget for sites connected to PleiadesOrchestra: one framework-agnostic web component, `<pleiades-chat>`. A round launcher button sits in a corner of the page (bottom-left by default) and opens a side panel with the chat. Built on [Alpine.js](https://alpinejs.dev) (the CSP build — works on sites that forbid `unsafe-eval`) bundled in, with motion on the browser's own Web Animations API; **under 40 kB brotli** (enforced by [size-limit](https://evilmartians.com/opensource/size-limit) in `bun run build`).

## Install

### npm registry

```sh
# npm
npm install @shalotts/pleiades-widget

# pnpm
pnpm add @shalotts/pleiades-widget

# yarn
yarn add @shalotts/pleiades-widget

# bun
bun add @shalotts/pleiades-widget
```

### JSR

```sh
# npm
npx jsr add @shalotts/pleiades-widget

# pnpm
pnpm dlx jsr add @shalotts/pleiades-widget

# yarn
yarn dlx jsr add @shalotts/pleiades-widget

# bun
bunx --bun jsr add @shalotts/pleiades-widget

# deno
deno add jsr:@shalotts/pleiades-widget
```

The JSR build is the same bundle; its typings leave out the `HTMLElementTagNameMap` entry (JSR refuses global augmentations), so type `document.createElement("pleiades-chat")` yourself if you need it.

### No package manager

Load the script from a CDN, e.g. `https://cdn.jsdelivr.net/npm/@shalotts/pleiades-widget/dist/pleiades-widget.js` (or `https://unpkg.com/@shalotts/pleiades-widget`).

Licensed under the [BSD 3-Clause License](LICENSE) — unlike the rest of the PleiadesOrchestra repository, which is AGPL-3.0, so a site may embed the widget without opening its own code. The bundle contains Alpine.js (MIT, see `THIRD-PARTY-NOTICES.md`).

## Use it

```html
<script src="pleiades-widget.js" defer></script>

<pleiades-chat
  agent-url="https://agent.example.com"
  publishable-key="pk_..."
></pleiades-chat>
```

Or from a bundler: `import "@shalotts/pleiades-widget"` (it registers the element; there are no exports). The element works the same inside React, Vue, Svelte or plain HTML.

| Attribute                            | Default           |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent-url`                          | — (required)      | Base URL of the orchestrator. `https` only (plain `http` is accepted for `localhost` only).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `publishable-key`                    | — (required)      | The channel's `pk_…` key from the admin panel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `position`                           | `bottom-left`     | Launcher corner: `bottom-left`, `bottom-right`, `top-left`, `top-right`. The panel slides in from the same side.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `heading`, `greeting`, `placeholder` | localized         | Panel title, first bubble, input hint.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `lang`                               | page language     | `en`, `ru` or `kk`; anything else is English.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `customer-context`                   | none              | Flat JSON object of data the site already knows (e.g. `'{"country":"Kazakhstan","city":"Qyzylorda"}'`) — see "Customer context" below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `hotkey`                             | `mod+j`           | Keyboard shortcut that opens and closes the panel (`mod` = Ctrl or ⌘; also `ctrl+shift+k`, `alt+/`). An empty value turns it off. Works the same on macOS (`⌘`), Windows and Linux (`Ctrl`); the letter is matched as typed, and by the physical key where the layout types something else (Option+M on a Mac, a Russian layout). The Windows key can't be used: the OS takes `Win+…` before the page, and neither can the combinations a browser keeps for itself (Ctrl+T, Ctrl+W, Ctrl+N…). The launcher's tooltip shows the shortcut (`Ctrl+J`, `⌘J` on a Mac) and the button carries `aria-keyshortcuts`. |
| `mic-hotkey`                         | `mod+shift+space` | Shortcut that starts and stops dictation while the panel is open; same format as `hotkey`. An empty value turns it off.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `expose-tools-to`                    | none              | Comma-separated origins (`https://a.example,https://b.example`) whose windows may list and run this page's WebMCP tools through `postMessage` (the embedding page, an opener, an iframe). Off by default: without it no other window can reach the page's tools (add to cart, checkout, order lookup…), and replies are always addressed to the asker's origin, never `*`. `*` is not accepted. Only the page that hosts the tools needs it; a page that merely _consumes_ tools from an `<iframe allow="tools">` does not.                                                                                   |
| `examples`                           | built-in three    | Up to three things to try, shown until the first message: a JSON array, e.g. `'["Find a jacket","Where is my order?"]'`. `'[]'` hides them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `labels`                             | built-in texts    | A JSON object overriding interface texts of the active language by dictionary key, e.g. `'{"send":"Go","stop":"Halt"}'`. Unknown keys are ignored.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Dictation: where the browser has the Web Speech API (`SpeechRecognition`, Chrome/Edge/Safari; Firefox keeps it behind a flag), a microphone button sits below the message box, next to Send: one press listens for one phrase in the widget's language and puts the text in the box (it is not sent by itself). Chrome and Safari send the audio to Google's / Apple's servers to recognize it. Where the API is missing the button stays but is dimmed, and hovering it says the browser doesn't support speech recognition; a refused microphone permission dims it the same way.
| `privacy-url` | Shalotts policy | Privacy policy linked in the panel's footer: set your own. `http(s)` only, absolute or relative to the page; an empty value removes the link, anything else removes it with a console warning. |
| `test-api` | absent | Boolean; also exposes `window.pleiadesChat.send(text)` for browser automation. Off by default (no global on production pages). |
| `open` | absent | Boolean; also a property: `el.open = true`, `el.toggle()`. |

### Customer context

`customer-context` forwards data the _site_ already has and the browser can't reliably detect itself — e.g. a delivery city picked from the site's own UI, not geolocation — to the orchestrator, as facts a store's GOAP actions can use (`customer:country`, `customer:city`, …; see `apps/docs/content/en/drafts/admin-api.md`'s `/v1/widget/messages`). Values must be flat strings/numbers/booleans; anything else (nested objects, arrays, invalid JSON) is dropped with a `[pleiades-widget] invalid_customer_context` console warning, not a fatal error.

**Keep it small, and don't put anything sensitive in it.** It's capped server-side at the same limit as a message's `text` (`WIDGET_MAX_TEXT_CHARS`, `413` past it), but today that data still ends up sitting in the orchestrator's **process memory** (`InMemoryWorldStateStore`, the default — not yet wired to the SQLite-backed store the codebase already has for this) for as long as a thread's plan run hasn't fully completed, with no size cap beyond the per-message one and no separate expiry. Treat it like `text`: a handful of short fields (country, city, a segment/tier label), never PII like full names, emails, phone numbers or free-form notes.

Theming: set `--pleiades-accent`, `--pleiades-accent-fg`, `--pleiades-bg`, `--pleiades-fg`, `--pleiades-muted`, `--pleiades-muted-fg`, `--pleiades-border`, `--pleiades-destructive`, `--pleiades-destructive-fg` on the element. Layout: `--pleiades-offset-top` (default `0px`) keeps that much free above the open panel, for a site's own fixed top bar. Fonts: `--pleiades-font-family` and `--pleiades-font-scale` (a multiplier of every text size, default `1.5`; `1` gives the compact 14 px base). The widget lives in a shadow root, so the host page's CSS can't break it — which also means a page's own stylesheet can't reach past these variables. For anything past color tokens (spacing, radius, shadows, hiding a part entirely), target the widget's [CSS Shadow Parts](https://developer.mozilla.org/en-US/docs/Web/CSS/::part) by name, e.g.:

```css
pleiades-chat::part(panel) {
	border-radius: 0;
}
pleiades-chat::part(send) {
	text-transform: uppercase;
}
```

Parts: `launcher`, `panel`, `header`, `close`, `messages`, `error`, `mode`, `hint`, `tooltip`, `composer`, `input`, `send`. `dist/pleiades-widget.css` (also importable as `@shalotts/pleiades-widget/style.css`) is the exact same, minified stylesheet the widget injects into its shadow root — a reference for which classes/parts exist and what they do by default. It isn't meant to be linked into a page as-is: shadow DOM won't apply it there anyway.

`el.getVisitorToken()` returns the visitor token of this browser, for the site's server-side `POST /v1/channels/:slug/identify` call (links an anonymous visitor to a logged-in account).

`el.resetSession()` starts a new conversation for the same visitor: a new thread, an empty panel, and the page's current tools announced again. The agent keeps what it learned per conversation (which store is open, the last product found), so a page that swaps one app for another calls it on every switch:

```js
const chat = document.querySelector("pleiades-chat");
demoPicker.addEventListener("change", () => chat.resetSession());
```

Apps that are really different sites are better served by separate channels (one `publishable-key` each): switching the key gives each its own conversation, kept across reloads.

Invalid configuration renders nothing and logs one `[pleiades-widget] <code>` line to the console (`missing_agent_url`, `invalid_agent_url`, `insecure_agent_url`, `missing_key`, `secret_key`, `invalid_key`). An origin the channel doesn't allow shows up as a network error: the server answers `403` without CORS headers, so the browser hides the reason.

## Types

The package ships TypeScript declarations (`types/`): the element interface, its attributes, and `HTMLElementTagNameMap`, so `document.createElement("pleiades-chat")` and `querySelector("pleiades-chat")` are typed in any project. For React JSX, import the augmentation once anywhere in the project:

```ts
import type {} from "@shalotts/pleiades-widget/react";

<pleiades-chat agent-url="https://agent.example.com" publishable-key="pk_…" position="bottom-right" />
```

`bun run check-types` compiles `types-test/`, which checks that the declarations accept the real API, reject misuse, and stay in sync with the class.

## WebMCP polyfill

The widget installs a WebMCP polyfill (`document.modelContext`) on load, on pages without native WebMCP. Native support is kept where a browser has it. Nothing to do on a page that already has the widget.

To use the polyfill without the widget, import it from its own entry. Importing registers nothing; call the function yourself:

```js
import { installWebMcpPolyfill } from "@shalotts/pleiades-widget/webmcp-polyfill";

installWebMcpPolyfill({ exposeToolsTo: ["https://embedder.example"] });
```

The options match the widget's `expose-tools-to` attribute: origins whose windows may list and run this page's tools through `postMessage`. Empty or omitted, no other window can reach them. The entry is an ES module (`dist/webmcp-polyfill.js`) with its own types.

## Which key goes where

| Key                      | Looks like | Where it goes                                                                                           | Visible to visitors?                                                             |
| ------------------------ | ---------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Public** (publishable) | `pk_…`     | The page: `publishable-key` of `<pleiades-chat>`, or a `VITE_…`/`NEXT_PUBLIC_…` variable that feeds it. | Yes, by design.                                                                  |
| **Secret**               | `sk_…`     | The site's **server** only, for `POST /v1/channels/:slug/identify` (`Authorization: Bearer sk_…`).      | **Never.** The widget refuses to start with one and tells you so in the console. |

The admin panel labels both on the Channels page; the secret key is shown once, when a channel is created or its keys are rotated. If a secret key ever ended up in a page or a client bundle, rotate it ("New keys").

## Security model

There is no secret in the page. The key is a _publishable_ one, public by design; what actually protects the channel is enforced by the orchestrator (`apps/docs/content/en/drafts/admin-api.md`, "Widget API"):

- **Origin allowlist** — every request must come from an origin listed on the channel; a browser can't fake `Origin`, so a copied key is useless on another site.
- **Visitor token** — the key is sent once, to get a random token (stored hashed server-side, sliding 24 h expiry). Every later request carries only the token, never the key.
- **Limits** — per-token and per-IP rate limits, IP blocks, a message length cap.

The widget adds:

- it refuses to start with a **secret key** (`sk_…`): such a key is for the site's backend and one in a page is already leaked;
- it refuses a plain-`http` agent URL (except `localhost`), so the token never travels in clear text, and a URL with embedded credentials;
- requests are sent with `credentials: "omit"` and `cache: "no-store"` — no cookies, nothing cached;
- the token and thread id are kept in `localStorage` under a name derived from agent URL + key (two sites never share a session), dropped when expired or refused (`401` → a fresh visitor), and never logged; storage that throws falls back to memory;
- all message text is set with `textContent`, never as HTML.

Pin the script with Subresource Integrity if you host it yourself, and don't put the token anywhere the page doesn't already trust.

## Develop

```bash
bun test src          # logic in src/lib: config, storage, API client, chat
bun run check-types
bun run lint
bun run build         # dist/pleiades-widget.{js,css}, then the 40 kB size check (js only)
bun run dev           # vite on :5199
```

`src/lib` is UI-free (config validation, session store, Widget API client, chat state machine) and unit-tested; `src/components` is the widget, as components — one directory each (`launcher`, `header`, `messages`, `error-line`, `composer`, `footer`, `panel`), with `<name>.model.ts` (plain logic, unit-tested without a DOM), `<name>.template.ts` (a static HTML string whose Alpine directives are only property and method names), `<name>.motion.ts` (Web Animations API: panel slide, bubble and flow-line entrances, typing dots; nothing moves under `prefers-reduced-motion`) and `<name>.ts` (binds them); `widget/widget.ts` assembles the components and starts Alpine per widget with `initTree`, never `Alpine.start()`, so the host page's own Alpine is untouched; `src/element.ts` connects attributes to both. Styles are `components/styles.css`, written with nesting and full class names (not abbreviated — the file doubles as the reference stylesheet below) and compiled by PostCSS (`postcss-nested` + `cssnano`). `element.ts` imports it twice — once `?inline`, for the string it injects into the shadow root at runtime, and once plain, which does nothing at runtime but makes Vite's own lib-mode CSS extraction also emit it as `dist/pleiades-widget.css` — same file, same PostCSS pass, no separate build step to keep in sync. See "Theming" above.

**WebMCP** (the only tool mode): `lib/webmcp.ts`'s `WebMcpProvider` is a narrow abstraction over the page's `document.modelContext` — an experimental, still-unstable browser API, so `chat.ts`'s round trip logic depends on this interface, not the real one, and is fully unit-tested against a fake provider instead. The tool catalog is registered once, via `POST /v1/widget/tools`, when the panel opens — not resent with every message; a real catalog is several kB, and doing that per message both wasted a Laya classification call and risked a `413` on `WIDGET_MAX_TEXT_CHARS`. When the server's reply needs a tool it can't call itself (only the browser can), the NDJSON stream ends on a `tool_call` line instead of `done`; `chat.ts` calls `webmcp.callTool(...)` and resumes via `POST /v1/widget/tool-results` — see `apps/docs/content/en/drafts/laya-autonomous-webmcp.md` for the full design and `apps/docs/content/en/drafts/admin-api.md` for the wire contract. No WebMCP provider in the page (every real browser today) means the widget never calls `/v1/widget/tools` at all, and the server never asks for one.

Why not Svelte: an empty Svelte 5 custom element is already ~11 kB brotli, Svelte 4 leaves ~6 kB for everything else. A message list doesn't need virtualization either — the server keeps only the last 10 messages per visitor.

## Automation / testing

**Replies.** `[title](url)` links in a reply (http/https only) show as buttons that open in a new tab. If a reply ends with a numbered list (`1. …` up to `9. …`), the list becomes buttons under it; clicking one, or pressing 1-9 while the panel is open, focus is inside it and the message box is empty, sends that option as the visitor's message. The message request then carries `replyTo` (the text of the reply being answered, at most 2000 characters). Every message also carries the visitor's local date (`clientDate`, `YYYY-MM-DD`) and `timeZone`.

`el.send(text)` sends a message exactly like a visitor typing and pressing Send (it opens the panel, runs the page's WebMCP tool calls) and resolves when the turn ends, never on a timer:

```js
const r = await document.querySelector("pleiades-chat").send("buy A, B, C");
// { requestId?, reply, steps: [{ text, phase }], status: "done" | "failed" | "error", error? }
```

`failed` means the site could not do the task (`error` holds its advice); `error` covers busy, not connected and server faults. With the `test-api` attribute the same is available as `window.pleiadesChat.send(text)`.
