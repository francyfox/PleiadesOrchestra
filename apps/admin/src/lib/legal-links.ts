const SITE = "https://pleiades.shalotts.site";

/** The terms and privacy pages a customer accepts at sign-up, in the panel's language. */
// shortcut: the hosted service's pages, also on a self-hosted panel; make the address a setting when one needs its own.
export function legalLinks(locale: string) {
	const base = locale === "ru" || locale === "kk" ? `${SITE}/${locale}` : SITE;
	return { terms: `${base}/terms/`, privacy: `${base}/privacy/` };
}
