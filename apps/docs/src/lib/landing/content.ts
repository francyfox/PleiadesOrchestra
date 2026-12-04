import { DEFAULT_LOCALE, type Locale } from "#lib/i18n.js";
import enCommon from "./locales/en/common.json";
import enFooter from "./locales/en/footer.json";
import enLegal from "./locales/en/legal.json";
import enNav from "./locales/en/nav.json";
import kkCommon from "./locales/kk/common.json";
import kkFooter from "./locales/kk/footer.json";
import kkLegal from "./locales/kk/legal.json";
import kkNav from "./locales/kk/nav.json";
import ruCommon from "./locales/ru/common.json";
import ruFooter from "./locales/ru/footer.json";
import ruLegal from "./locales/ru/legal.json";
import ruNav from "./locales/ru/nav.json";

// Site words outside the docs: `locales/<locale>/<section>.json` (i18next-style, one file per section).
// `ru` and `kk` are typed as `en`'s shape, so a missing or renamed key is a type error.
const en = {
	nav: enNav,
	footer: enFooter,
	common: enCommon,
	legal: enLegal,
};

export type LandingContent = typeof en;

const ru: LandingContent = {
	nav: ruNav,
	footer: ruFooter,
	common: ruCommon,
	legal: ruLegal,
};

const kk: LandingContent = {
	nav: kkNav,
	footer: kkFooter,
	common: kkCommon,
	legal: kkLegal,
};

/** Sections of the landing on shalotts.site the footer links to (`#<id>`), labels from `nav.json`. */
export const LANDING_SECTIONS = [
	"flow",
	"benefits",
	"platforms",
	"pricing",
] as const satisfies (keyof LandingContent["nav"])[];

/** Legal pages: routes `/<slug>/` per locale, text in `locales/<locale>/legal.json`. */
export const LEGAL_PAGES = ["privacy", "terms", "refund"] as const;

const content: Record<Locale, LandingContent> = { en, ru, kk };

export function landingContent(locale?: string): LandingContent {
	return content[(locale || DEFAULT_LOCALE) as Locale] ?? en;
}
