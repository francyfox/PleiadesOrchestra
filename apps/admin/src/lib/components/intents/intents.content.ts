import { type Dictionary, t } from "intlayer";

const intentsContent = {
	key: "intents",
	content: {
		title: t({
			ru: "Намерения",
			en: "Intents",
			kk: "Ниеттер",
		}),
		hint: t({
			ru: "Сообщения, по которым классификатор определил намерение. Ответы модели ждут вашего решения и ни на что не влияют, пока вероятность ниже порога (DECISION_AUTO_APPROVE_CONFIDENCE): ответы выше него подтверждаются сами и помечены «авто». Ответы delta вероятности не имеют и всегда ждут. Остальные сайт учит только после того, как вы их подтвердили или исправили.",
			en: "Messages the classifier decided an intent for. A model's answers wait for your verdict and change nothing while their probability is below the threshold (DECISION_AUTO_APPROVE_CONFIDENCE); above it they are approved on their own and marked auto. Delta's answers carry no probability and always wait. A site learns from the rest only once you approve or correct them.",
			kk: "Классификатор ниетін анықтаған хабарламалар. Ықтималдық шектен (DECISION_AUTO_APPROVE_CONFIDENCE) төмен болса, модель жауаптары сіздің шешіміңізді күтеді және ештеңеге әсер етпейді; жоғары болса, олар өздігінен расталып, «авто» деп белгіленеді. delta жауаптарында ықтималдық жоқ, олар әрқашан күтеді. Қалғандарынан сайт тек сіз растағаннан немесе түзеткеннен кейін үйренеді.",
		}),
		empty: t({
			ru: "Пока нечего проверять",
			en: "Nothing to review yet",
			kk: "Әзірге тексеретін ештеңе жоқ",
		}),
		noMatch: t({
			ru: "Под фильтр ничего не подошло",
			en: "Nothing matches the filter",
			kk: "Сүзгіге ештеңе сәйкес келмеді",
		}),
		columns: {
			text: t({ ru: "Сообщение", en: "Message", kk: "Хабарлама" }),
			intent: t({ ru: "Намерение", en: "Intent", kk: "Ниет" }),
			channel: t({ ru: "Канал", en: "Channel", kk: "Арна" }),
			status: t({ ru: "Решение", en: "Verdict", kk: "Шешім" }),
			source: t({ ru: "Метка от", en: "Label by", kk: "Белгіні қойған" }),
			seen: t({ ru: "Раз", en: "Seen", kk: "Рет" }),
			updated: t({ ru: "Обновлено", en: "Updated", kk: "Жаңартылған" }),
		},
		status: {
			pending: t({ ru: "ждёт решения", en: "pending", kk: "шешім күтуде" }),
			approved: t({ ru: "подтверждено", en: "approved", kk: "расталған" }),
			rejected: t({ ru: "отклонено", en: "rejected", kk: "қабылданбаған" }),
		},
		autoApproved: t({ ru: "авто", en: "auto", kk: "авто" }),
		source: {
			model: t({ ru: "модель", en: "model", kk: "модель" }),
			admin: t({ ru: "админ", en: "admin", kk: "әкімші" }),
		},
		filters: {
			status: t({ ru: "Решение", en: "Verdict", kk: "Шешім" }),
			allStatuses: t({
				ru: "Любое решение",
				en: "Any verdict",
				kk: "Кез келген шешім",
			}),
			channel: t({ ru: "Канал", en: "Channel", kk: "Арна" }),
			allChannels: t({
				ru: "Все каналы",
				en: "All channels",
				kk: "Барлық арналар",
			}),
			search: t({ ru: "Поиск…", en: "Search…", kk: "Іздеу…" }),
			nothingFound: t({
				ru: "Ничего не найдено",
				en: "Nothing found",
				kk: "Ештеңе табылмады",
			}),
		},
		actions: {
			approve: t({ ru: "Подтвердить", en: "Approve", kk: "Растау" }),
			reject: t({ ru: "Отклонить", en: "Reject", kk: "Қабылдамау" }),
			correct: t({ ru: "Исправить", en: "Correct", kk: "Түзету" }),
			openRequest: t({
				ru: "Открыть запрос",
				en: "Open the request",
				kk: "Сұрауды ашу",
			}),
		},
		sets: {
			open: t({
				ru: "Наборы намерений",
				en: "Intent sets",
				kk: "Ниет жиынтықтары",
			}),
			title: t({
				ru: "Наборы намерений",
				en: "Intent sets",
				kk: "Ниет жиынтықтары",
			}),
			description: t({
				ru: "Набор только добавляет порядок шагов и защиту опасных действий, инструменты сайта он не скрывает. Подключается к каналу при создании или правке.",
				en: "A set only adds the order of steps and a guard on dangerous actions, it hides none of the site's tools. It is attached to a channel when you create or edit it.",
				kk: "Жиынтық тек қадамдар тәртібін және қауіпті әрекеттерден қорғауды қосады, сайт құралдарын жасырмайды. Арнаны құрғанда немесе өзгерткенде қосылады.",
			}),
			search: t({
				ru: "Поиск набора…",
				en: "Search sets…",
				kk: "Жиынтықты іздеу…",
			}),
			empty: t({
				ru: "Нет такого набора",
				en: "No such set",
				kk: "Мұндай жиынтық жоқ",
			}),
			showCode: t({ ru: "Показать код", en: "Show code", kk: "Кодты көрсету" }),
			descriptions: {
				shop: t({
					ru: "Интернет-магазин: поиск, выбор, корзина, оформление. Порядок шагов (поиск перед добавлением) и защита: оформление и удаление только по явным словам покупателя.",
					en: "Online shop: search, pick, cart, checkout. The order of steps (a search before an add) and a guard: checkout and removal only on the shopper's explicit words.",
					kk: "Интернет-дүкен: іздеу, таңдау, себет, рәсімдеу. Қадамдар тәртібі (қосудан бұрын іздеу) және қорғау: рәсімдеу мен жою тек сатып алушының анық сөздерімен.",
				}),
			},
		},
		correctDialog: {
			title: t({
				ru: "Исправить намерение",
				en: "Correct the intent",
				kk: "Ниетті түзету",
			}),
			description: t({
				ru: "Выбранное намерение будет подтверждено сразу: сайт начнёт отвечать так на это сообщение и похожие.",
				en: "The chosen intent is approved at once: the site will answer this message and similar ones with it.",
				kk: "Таңдалған ниет бірден расталады: сайт осы және ұқсас хабарламаларға солай жауап береді.",
			}),
			save: t({ ru: "Сохранить", en: "Save", kk: "Сақтау" }),
		},
	},
} satisfies Dictionary;

export default intentsContent;
