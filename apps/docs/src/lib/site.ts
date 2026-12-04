// PleiadesOrchestra site constants.
import { type Locale, localizeHref } from "./i18n.ts";

export const SITE = {
	title: "PleiadesOrchestra",
	description:
		"Open-source GOAP orchestrator for tiny models: a website chatbot that works through MCP and WebMCP tools.",
};
/** Public origin: OpenGraph/Twitter need absolute URLs (`og:url`, `og:image`). */
export const SITE_URL = "https://pleiades.shalotts.site";
/** The product's landing is the home page of shalotts.site. */
export const HOME_ORIGIN = "https://shalotts.site";
export const homeUrl = (locale: Locale) =>
	`${HOME_ORIGIN}${localizeHref("/", locale)}`;
/** 1200×630 share card (static/og.jpg): the logo, the name and the tagline. */
export const OG_IMAGE = { url: `${SITE_URL}/og.jpg`, width: 1200, height: 630 };

export const PLEIADES_REPO_URL =
	"https://github.com/francyfox/PleiadesOrchestra";
/** The hosted admin panel's sign-in. */
export const PLEIADES_PANEL_LOGIN_URL =
	"https://pleiades-panel.shalotts.site/user/login";
export const PLEIADES_TERMS_URL = `${PLEIADES_REPO_URL}/blob/master/COMMERCIAL-LICENSE.md`;
export const PLEIADES_CONTACT = "francyfox@protonmail.com";
// Polar checkout link of the commercial license. Empty = the landing falls back to a mailto: request
// to PLEIADES_CONTACT. Keep the price text in LandingPricing in sync.
export const PLEIADES_BUY_URL =
	"https://buy.polar.sh/polar_cl_cL84qAaekbAJYEAnR1CTymWEyFvSCwUPyO0hL2mYxnw";
// The "Cloud" plan ($20/month) is bought from the cabinet's billing page: it checks out via the API so
// the subscription is linked to the account (POLAR_PLAN_PRODUCT_ID in admin-api/alpha-orchestrator).
// Keep the price text in LandingPricing and apps/admin billing-actions.svelte in sync.
export const PLEIADES_PANEL_BILLING_URL =
	"https://pleiades-panel.shalotts.site/billing";
