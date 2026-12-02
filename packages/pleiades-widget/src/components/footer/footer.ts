import { defineComponent } from "../component.ts";
import { createFooterModel } from "./footer.model.ts";
import { footerTemplate } from "./footer.template.ts";

export const createFooter = (label: string, href?: string) =>
	defineComponent("footer", createFooterModel(label, href), footerTemplate);
