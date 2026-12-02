/** The credit line and the site owner's privacy link (`privacy-url`; empty `href` = no link). */
export function createFooterModel(label: string, href = "") {
	return { label, href };
}
