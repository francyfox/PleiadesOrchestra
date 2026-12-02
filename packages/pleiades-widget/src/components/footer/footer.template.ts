import { LOGO } from "../icons.ts";

/** The branding line (static) and the privacy link (bound to the model). */
export const footerTemplate = (
	scope: string,
	year = new Date().getFullYear(),
) =>
	`<footer x-data="${scope}">${LOGO}<span>© ${year} 
			<a href="https://pleiades.shalotts.site/" target="_blank" rel="noopener noreferrer">Shalotts</a></span>
		<a part="privacy" x-show="href" x-bind:href="href" x-text="label" target="_blank" rel="noopener noreferrer"></a>
	</footer>`;
