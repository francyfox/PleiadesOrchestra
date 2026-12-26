import { type Dictionary, insert, t } from "intlayer";

const errorContent = {
	key: "app-error",
	content: {
		title: t({
			ru: insert("Ошибка {{status}}"),
			en: insert("Error {{status}}"),
			kk: insert("Қате {{status}}"),
		}),
		clientTitle: t({
			ru: "Не удалось показать страницу",
			en: "The page could not be shown",
			kk: "Бетті көрсету мүмкін болмады",
		}),
		clientError: t({
			ru: "Обновите страницу. Если ошибка повторится, сообщите администратору текст ниже.",
			en: "Reload the page. If the error comes back, send the text below to your administrator.",
			kk: "Бетті жаңартыңыз. Қате қайталанса, төмендегі мәтінді әкімшіге жіберіңіз.",
		}),
		orchestratorDown: t({
			ru: "Оркестратор недоступен.",
			en: "The orchestrator is unreachable.",
			kk: "Оркестратор қолжетімсіз.",
		}),
	},
} satisfies Dictionary;

export default errorContent;
