import { installWebMcpPolyfill } from "@repo/webmcp-polyfill";
// `?inline` gives the string this class injects into the shadow root at
// runtime; the plain import (unused otherwise) makes Vite also emit the
// same, identically-processed stylesheet as a standalone `dist/pleiades-widget.css`
// asset — a reference for integrators, see the "Theming" section of the README.
import css from "@/components/styles.css?inline";
import { createWidgetApi } from "@/lib/api/api.ts";
import { type Chat, createChat, type SendResult } from "@/lib/chat/chat.ts";
import {
	describeConfigError,
	normalizePosition,
	parseCustomerContext,
	parseExamples,
	parseLabels,
	privacyLink,
	resolveConfig,
} from "@/lib/config/config.ts";
import {
	formatHotkey,
	keyShortcuts,
	parseHotkey,
} from "@/lib/hotkey/hotkey.ts";
import { type Lang, pickLang, type Strings, strings } from "@/lib/i18n/i18n.ts";
import { currentPage } from "@/lib/page/page.ts";
import { createDictation, speechLang } from "@/lib/speech/speech.ts";
import {
	createSessionStore,
	type SessionStore,
} from "@/lib/storage/storage.ts";
import { createDocumentWebMcpProvider } from "@/lib/webmcp/webmcp.ts";
import "@/components/styles.css";
import { createWidget, type Widget } from "@/components/widget/widget.ts";

/** Mirrors the server's `WIDGET_MAX_TEXT_CHARS` default. */
const MAX_CHARS = 2000;

/** Ctrl+J, or ⌘J on a Mac: the same shortcut as the demo shop's own assistant. */
const DEFAULT_HOTKEY = "mod+j";
/**
 * Ctrl/⌘+Shift+Space: starts and stops dictation while the panel is open. Not a
 * letter with Alt: Alt+<letter> belongs to browser menus, extensions and, on
 * Linux with Alt+Shift as the layout switch, to the keyboard.
 */
const DEFAULT_MIC_HOTKEY = "mod+shift+space";

/** Property name → attribute name. Everything is configured through attributes. */
const ATTRIBUTES = {
	agentUrl: "agent-url",
	publishableKey: "publishable-key",
	position: "position",
	heading: "heading",
	greeting: "greeting",
	placeholder: "placeholder",
	lang: "lang",
	customerContext: "customer-context",
	examples: "examples",
	labels: "labels",
	hotkey: "hotkey",
	micHotkey: "mic-hotkey",
	exposeToolsTo: "expose-tools-to",
	testApi: "test-api",
	privacyUrl: "privacy-url",
} as const;

type Prop = keyof typeof ATTRIBUTES;

/**
 * `<pleiades-chat agent-url="…" publishable-key="pk_…">` — a launcher button
 * and a side panel with the chat, in a shadow root so the host page's CSS
 * can't reach it. All state lives in `lib/chat`; this class only wires
 * attributes to it and mounts the widget (`components/`).
 */
export class PleiadesChat extends HTMLElement {
	static observedAttributes = [...Object.values(ATTRIBUTES), "open"];

	declare agentUrl: string;
	declare publishableKey: string;
	declare position: string;
	declare heading: string;
	declare greeting: string;
	declare placeholder: string;
	declare lang: string;
	declare customerContext: string;
	declare examples: string;
	declare labels: string;
	declare hotkey: string;
	declare micHotkey: string;
	declare exposeToolsTo: string;
	declare testApi: string;
	declare privacyUrl: string;

	#root = this.attachShadow({ mode: "open" });
	#chat?: Chat;
	#scope = "";
	#store?: SessionStore;
	/** The language the visitor picked in the header (kept per site in the widget's storage). */
	#chosen?: Lang;
	#ui?: Widget;
	#off?: () => void;
	#pending = false;
	#customerContext?: ReturnType<typeof parseCustomerContext>;
	#timer?: ReturnType<typeof setTimeout>;

	attributeChangedCallback(name: string) {
		if (name === "open") this.#syncOpen();
		else this.#schedule();
	}

	connectedCallback() {
		document.addEventListener("keydown", this.#onKeyDown);
		this.#schedule();
	}

	/** An attribute's shortcut, or the default while the attribute is absent (an empty one turns it off). */
	#hotkey(attribute: string, fallback: string) {
		return this.hasAttribute(attribute)
			? this.getAttribute(attribute)
			: fallback;
	}

	/**
	 * `hotkey` (default Ctrl/⌘+J) opens and closes the panel; `mic-hotkey`
	 * (default Ctrl/⌘+Shift+Space) starts and stops dictation while it is open.
	 */
	#onKeyDown = (event: KeyboardEvent) => {
		if (!this.#ui || event.repeat) return;
		if (parseHotkey(this.#hotkey("hotkey", DEFAULT_HOTKEY))?.(event)) {
			event.preventDefault();
			this.toggle();
		} else if (
			this.open &&
			parseHotkey(this.#hotkey("mic-hotkey", DEFAULT_MIC_HOTKEY))?.(event)
		) {
			event.preventDefault();
			this.#ui.toggleMic();
		}
	};

	disconnectedCallback() {
		document.removeEventListener("keydown", this.#onKeyDown);
		this.#chat?.dispose();
		this.#syncTestApi(false);
		this.#off?.();
		this.#ui?.destroy();
		this.#off = this.#chat = this.#ui = undefined;
		this.#scope = "";
		this.#root.replaceChildren();
	}

	get open() {
		return this.hasAttribute("open");
	}

	set open(value: boolean) {
		this.toggleAttribute("open", Boolean(value));
	}

	toggle() {
		this.open = !this.open;
	}

	/** For the site's server-side `identify` call: the visitor token of this browser. */
	getVisitorToken(): Promise<string | undefined> {
		return this.#chat?.getVisitorToken() ?? Promise.resolve(undefined);
	}

	/** A new conversation for the same visitor (a page that swaps one app for another). */
	async resetSession(): Promise<void> {
		// Attributes changed in the same tick (another key) remount on a
		// microtask: reset the chat they make, not the one being replaced.
		if (this.#pending) await Promise.resolve();
		await this.#chat?.resetSession();
	}

	/**
	 * Sends `text` exactly as if typed and submitted (same bubble, same WebMCP
	 * tool calls, same resume loop), opening the panel if needed, and resolves
	 * when the turn ends — never rejects: busy / not connected come back as
	 * `status: "error"`.
	 */
	send(text: string): Promise<SendResult> {
		const chat = this.#chat;
		if (!chat)
			return Promise.resolve<SendResult>({
				reply: "",
				steps: [],
				status: "error",
				error: "not configured",
			});
		this.open = true;
		return chat.send(text, this.#customerContext);
	}

	// Attributes arrive one by one while the parser/framework sets them: rebuild once, in a microtask.
	#schedule() {
		if (this.#pending) return;
		this.#pending = true;
		queueMicrotask(() => {
			this.#pending = false;
			if (this.isConnected) this.#mount();
		});
	}

	#mount() {
		const attr = (prop: Prop) => this.getAttribute(ATTRIBUTES[prop]) ?? "";
		const config = resolveConfig({
			agentUrl: attr("agentUrl"),
			publishableKey: attr("publishableKey"),
		});

		clearTimeout(this.#timer);
		this.#off?.();
		this.#ui?.destroy();
		if (!config.ok) {
			this.#chat?.dispose();
			this.#chat = this.#ui = this.#off = this.#store = undefined;
			this.#scope = "";
			this.#root.replaceChildren();
			// Reported on the next tick so half-set attributes don't log a transient error.
			this.#timer = setTimeout(
				() =>
					console.error(
						`[pleiades-widget] ${describeConfigError(config.error)}`,
					),
				0,
			);
			return;
		}

		installWebMcpPolyfill({
			exposeToolsTo: attr("exposeToolsTo")
				.split(",")
				.map((o) => o.trim())
				.filter(Boolean),
		});
		// A page that registers its own tools (the WordPress plugin) waits for this: the polyfill is installed lazily, at mount.
		document.dispatchEvent(new Event("pleiades:webmcp-ready"));
		const webmcp = createDocumentWebMcpProvider();
		const scope = `${config.config.agentUrl} ${config.config.publishableKey}`;
		if (!this.#chat || scope !== this.#scope) {
			// Switched to another channel: the old chat would keep announcing
			// the page's tools to the channel it was made for.
			this.#chat?.dispose();
			this.#store = createSessionStore(config.config);
			this.#chosen = this.#store.loadLang();
			this.#chat = createChat({
				api: createWidgetApi({
					...config.config,
					// Read at every request: the picker can change it any time.
					language: () => ({
						lang: this.#lang(),
						chosen: this.#chosen !== undefined,
					}),
				}),
				store: this.#store,
				// Absent in every real browser today (see `webmcp.ts`).
				webmcp,
				// Read at every request: the page changes under a single-page app.
				page: () => currentPage(),
				maxChars: MAX_CHARS,
			});
			this.#scope = scope;
		}
		this.#customerContext = parseCustomerContext(attr("customerContext"));
		this.#renderUi();
	}

	/** The widget's language: the visitor's pick, else the `lang` attribute, the page's, the browser's. */
	#lang(): Lang {
		return pickLang(
			this.#chosen,
			this.getAttribute(ATTRIBUTES.lang),
			document.documentElement.lang,
			navigator.language,
		);
	}

	/** Builds the widget UI over the running chat; a language switch calls it again, the chat and its thread stay. */
	#renderUi() {
		const chat = this.#chat;
		if (!chat) return;
		const attr = (prop: Prop) => this.getAttribute(ATTRIBUTES[prop]) ?? "";
		const customerContext = this.#customerContext;
		this.#off?.();
		this.#ui?.destroy();
		const lang = this.#lang();
		const base = strings[lang];
		const s: Strings = { ...base, ...parseLabels(attr("labels"), base) };
		const toggleSpec = this.#hotkey("hotkey", DEFAULT_HOTKEY);
		const ui = createWidget({
			s,
			lang,
			position: normalizePosition(attr("position")),
			privacyUrl: privacyLink(
				this.getAttribute(ATTRIBUTES.privacyUrl),
				lang,
				document.baseURI,
			),
			heading: attr("heading") || s.title,
			greeting: attr("greeting") || s.hello,
			placeholder: attr("placeholder") || s.ph,
			examples: parseExamples(attr("examples")) ?? s.examples,
			dictation: createDictation(speechLang(lang)),
			shortcuts: {
				toggle: formatHotkey(toggleSpec),
				keyshortcuts: keyShortcuts(toggleSpec),
				mic: formatHotkey(this.#hotkey("mic-hotkey", DEFAULT_MIC_HOTKEY)),
			},
			maxChars: MAX_CHARS,
			onToggle: () => this.toggle(),
			onClose: () => {
				this.open = false;
			},
			onLang: (picked) => {
				this.#chosen = picked;
				this.#store?.saveLang(picked);
				this.#renderUi();
				this.#ui?.focusLang();
			},
			onSend: (text) => void chat.send(text, customerContext),
			onPick: (text, replyTo) =>
				void chat.send(text, customerContext, undefined, replyTo),
			onStop: () => chat.stop(),
			onContinue: () => void chat.continuePending(),
			onCancel: () => void chat.cancelPending(),
			onRetry: () => void chat.retryPending(customerContext),
		});
		this.#ui = ui;
		let busy = chat.state.busy;
		this.#off = chat.subscribe((state) => {
			ui.render(state);
			// Pages that navigate (WordPress) wait for these: a reload before the turn ends loses its next step.
			if (busy !== state.busy)
				document.dispatchEvent(
					new Event(state.busy ? "pleiades:turn-start" : "pleiades:turn-end"),
				);
			busy = state.busy;
		});
		ui.render(chat.state);
		const style = document.createElement("style");
		style.textContent = css;
		this.#root.replaceChildren(style, ui.el);
		// Alpine starts on the element once it is in the shadow root.
		ui.start();
		this.#syncOpen();
		this.#syncTestApi(this.hasAttribute("test-api"));
	}

	/** `test-api` attribute: `window.pleiadesChat.send(text)` for browser automation. Off by default — no global on production pages. */
	#syncTestApi(on: boolean) {
		const w = window as { pleiadesChat?: { send: PleiadesChat["send"] } };
		if (on) w.pleiadesChat = { send: (text) => this.send(text) };
		else if (w.pleiadesChat) delete w.pleiadesChat;
	}

	#syncOpen() {
		this.#ui?.setOpen(this.open);
		if (this.open) void this.#chat?.init();
	}
}

for (const [prop, attribute] of Object.entries(ATTRIBUTES)) {
	Object.defineProperty(PleiadesChat.prototype, prop, {
		get(this: PleiadesChat) {
			return this.getAttribute(attribute) ?? "";
		},
		set(this: PleiadesChat, value: unknown) {
			if (value === null || value === undefined)
				this.removeAttribute(attribute);
			else this.setAttribute(attribute, String(value));
		},
	});
}
