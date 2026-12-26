import { type Dictionary, insert, t } from "intlayer";

const dashboardContent = {
	key: "dashboard",
	content: {
		title: t({ ru: "Дашборд", en: "Dashboard", kk: "Бақылау тақтасы" }),
		activity: t({
			ru: insert("Токенов за год: {{total}}"),
			en: insert("{{total}} tokens in the last year"),
			kk: insert("Бір жылдағы токендер: {{total}}"),
		}),
		activityTokens: t({
			ru: insert("Токенов: {{tokens}}"),
			en: insert("Tokens: {{tokens}}"),
			kk: insert("Токендер: {{tokens}}"),
		}),
		spent: t({
			ru: insert("Расход: {{total}}"),
			en: insert("Spend: {{total}}"),
			kk: insert("Шығын: {{total}}"),
		}),
		visitors: t({ ru: "Посетители", en: "Visitors", kk: "Келушілер" }),
		pendingLink: t({
			ru: insert("ждут белого списка: {{count}}"),
			en: insert("awaiting whitelist: {{count}}"),
			kk: insert("ақ тізімді күтуде: {{count}}"),
		}),
		blocked: t({
			ru: insert("заблокировано: {{count}}"),
			en: insert("blocked: {{count}}"),
			kk: insert("бұғатталған: {{count}}"),
		}),
		anonymous: t({
			ru: insert("анонимных: {{count}}"),
			en: insert("anonymous: {{count}}"),
			kk: insert("анонимді: {{count}}"),
		}),
		usageByDay: t({
			ru: "Расход токенов по дням (30 дней)",
			en: "Token usage per day (30 days)",
			kk: "Күн бойынша токен шығыны (30 күн)",
		}),
		topVisitors: t({
			ru: "Топ посетителей по расходу",
			en: "Top visitors by usage",
			kk: "Шығын бойынша үздік келушілер",
		}),
		byChannel: t({
			ru: "Расход по каналам",
			en: "Usage by channel",
			kk: "Арналар бойынша шығын",
		}),
		byModel: t({
			ru: "Расход и цена по моделям",
			en: "Usage and price by model",
			kk: "Модельдер бойынша шығын және баға",
		}),
		spendByDay: t({
			ru: insert("Расход в долларах по дням (30 дней, всего {{total}})"),
			en: insert("Spend per day (30 days, {{total}} in total)"),
			kk: insert("Күн бойынша шығын (30 күн, барлығы {{total}})"),
		}),
		spendByDayTr: t({
			ru: insert("Расход в трени по дням (30 дней, всего {{total}})"),
			en: insert("Spend in trenni per day (30 days, {{total}} in total)"),
			kk: insert("Күн бойынша трени шығыны (30 күн, барлығы {{total}})"),
		}),
		pricesNote: t({
			ru: "Цена — по тарифам OpenRouter на сегодня, применена ко всем токенам периода; локальные модели бесплатны. Нет цен — прочерк.",
			en: "Prices are OpenRouter's today, applied to all tokens of the period; local models are free. No prices — a dash.",
			kk: "Баға — OpenRouter-дің бүгінгі тарифі, кезеңнің барлық токендеріне қолданылған; жергілікті модельдер тегін. Баға жоқ — сызықша.",
		}),
		finance: {
			modelSpend: t({
				ru: "Расход моделей",
				en: "Model spend",
				kk: "Модель шығыны",
			}),
			revenue: t({ ru: "Выручка", en: "Revenue", kk: "Түсім" }),
			losses: t({
				ru: "Потери (комиссии и налог)",
				en: "Losses (fees and tax)",
				kk: "Шығындар (комиссия және салық)",
			}),
			netProfit: t({
				ru: "Чистая прибыль",
				en: "Net profit",
				kk: "Таза пайда",
			}),
			note: t({
				ru: insert(
					"30 дней, заказов: {{orders}}, только USD. Нет цен моделей — прочерк.",
				),
				en: insert(
					"30 days, {{orders}} orders, USD only. No model prices — a dash.",
				),
				kk: insert(
					"30 күн, тапсырыс: {{orders}}, тек USD. Модель бағасы жоқ — сызықша.",
				),
			}),
		},
		columns: {
			model: t({ ru: "Модель", en: "Model", kk: "Модель" }),
			spend: t({ ru: "Расход", en: "Spend", kk: "Шығын" }),
			price: t({
				ru: "Цена за 1M (вход / выход)",
				en: "Price per 1M (in / out)",
				kk: "1M үшін баға (кіріс / шығыс)",
			}),
			visitor: t({ ru: "Посетитель", en: "Visitor", kk: "Келуші" }),
			channel: t({ ru: "Канал", en: "Channel", kk: "Арна" }),
			input: t({ ru: "Вход", en: "Input", kk: "Кіріс" }),
			output: t({ ru: "Выход", en: "Output", kk: "Шығыс" }),
			calls: t({ ru: "Вызовов", en: "Calls", kk: "Шақырулар" }),
			avgLatency: t({
				ru: "Ср. латентность",
				en: "Avg latency",
				kk: "Орт. кідіріс",
			}),
		},
	},
} satisfies Dictionary;

export default dashboardContent;
