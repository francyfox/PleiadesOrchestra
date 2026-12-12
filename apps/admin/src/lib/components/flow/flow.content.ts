import { type Dictionary, insert, t } from "intlayer";

const flowContent = {
	key: "flow",
	content: {
		title: t({
			ru: "Flow — запросы",
			en: "Flow — requests",
			kk: "Flow — сұраулар",
		}),
		hint: t({
			ru: "Один запрос — одно сообщение пользователя: от промпта через план до ответа. Откройте запрос, чтобы увидеть его граф решения.",
			en: "One request is one user message: from the prompt through the plan to the answer. Open one to see its decision graph.",
			kk: "Бір сұрау — пайдаланушының бір хабарламасы: промптан жоспар арқылы жауапқа дейін. Шешім графын көру үшін біреуін ашыңыз.",
		}),
		filters: {
			status: t({ ru: "Статус", en: "Status", kk: "Күйі" }),
			allStatuses: t({
				ru: "Все статусы",
				en: "All statuses",
				kk: "Барлық күйлер",
			}),
			search: t({ ru: "Поиск…", en: "Search…", kk: "Іздеу…" }),
			nothingFound: t({
				ru: "Ничего не найдено",
				en: "Nothing found",
				kk: "Ештеңе табылмады",
			}),
			intent: t({ ru: "Намерение", en: "Intent", kk: "Ниет" }),
			anyIntent: t({
				ru: "Любое намерение",
				en: "Any intent",
				kk: "Кез келген ниет",
			}),
			noMatch: t({
				ru: "Под фильтр ничего не подошло",
				en: "Nothing matches the filter",
				kk: "Сүзгіге ештеңе сәйкес келмеді",
			}),
		},
		choices: {
			chosen: t({ ru: "выбрано", en: "chosen", kk: "таңдалды" }),
			notSaid: t({ ru: "не сказано", en: "not said", kk: "айтылмаған" }),
			more: t({
				ru: insert("+{{count}} ещё"),
				en: insert("+{{count}} more"),
				kk: insert("+{{count}} тағы"),
			}),
		},
		trace: {
			button: t({ ru: "Трейс", en: "Trace", kk: "Трейс" }),
			title: t({
				ru: "Трейс запроса",
				en: "Request trace",
				kk: "Сұрау трейсі",
			}),
			description: t({
				ru: "Формат Model Context Tool Inspector: промпт, вызовы тулов браузера и их ответы, ответ пользователю. Модель в трейсе условная — это GOAP-цепочка.",
				en: "Model Context Tool Inspector format: the prompt, the browser tool calls and their answers, the reply. The model in the trace is nominal — it is the GOAP chain.",
				kk: "Model Context Tool Inspector форматы: промпт, браузер тул шақырулары мен жауаптары, жауап. Трейстегі модель шартты — бұл GOAP тізбегі.",
			}),
			download: t({
				ru: "Скачать .json",
				en: "Download .json",
				kk: ".json жүктеу",
			}),
			loading: t({ ru: "Загрузка…", en: "Loading…", kk: "Жүктелуде…" }),
			failed: t({
				ru: "Не удалось собрать трейс",
				en: "Couldn't build the trace",
				kk: "Трейсті құру мүмкін болмады",
			}),
		},
		outcome: {
			title: t({ ru: "Итог", en: "Outcome", kk: "Нәтиже" }),
			failedAt: t({
				ru: insert("Остановился на шаге «{{step}}»"),
				en: insert("Stopped at step “{{step}}”"),
				kk: insert("«{{step}}» қадамында тоқтады"),
			}),
			open: t({ ru: "Открыть шаг", en: "Open the step", kk: "Қадамды ашу" }),
			abandoned: t({
				ru: "Браузер не ответил на вызов тула — запрос брошен.",
				en: "The browser never answered the tool call — the request was abandoned.",
				kk: "Браузер тул шақыруына жауап бермеді — сұрау тасталды.",
			}),
			pending: t({
				ru: "Ответа пока нет — запрос ещё выполняется.",
				en: "No reply yet — the request is still in progress.",
				kk: "Жауап әлі жоқ — сұрау әлі орындалуда.",
			}),
		},
		requests: {
			title: t({
				ru: "Последние запросы",
				en: "Recent requests",
				kk: "Соңғы сұраулар",
			}),
			empty: t({
				ru: "Запросов пока не было",
				en: "No requests yet",
				kk: "Әзірге сұраулар болмады",
			}),
			noPrompt: t({ ru: "(без текста)", en: "(no text)", kk: "(мәтінсіз)" }),
			columns: {
				started: t({ ru: "Начат", en: "Started", kk: "Басталды" }),
				prompt: t({ ru: "Запрос", en: "Request", kk: "Сұрау" }),
				status: t({ ru: "Статус", en: "Status", kk: "Күйі" }),
				intent: t({ ru: "Намерение", en: "Intent", kk: "Ниет" }),
				steps: t({ ru: "Шаги", en: "Steps", kk: "Қадамдар" }),
				duration: t({ ru: "Время", en: "Time", kk: "Уақыт" }),
			},
			status: {
				running: t({ ru: "выполняется", en: "running", kk: "орындалуда" }),
				waiting: t({
					ru: "ждёт браузер",
					en: "waiting for browser",
					kk: "браузерді күтуде",
				}),
				succeeded: t({ ru: "готово", en: "done", kk: "дайын" }),
				failed: t({ ru: "ошибка", en: "failed", kk: "қате" }),
				abandoned: t({ ru: "брошен", en: "abandoned", kk: "тасталған" }),
				interrupted: t({ ru: "прервался", en: "interrupted", kk: "үзілді" }),
				cancelled: t({ ru: "отменён", en: "cancelled", kk: "бас тартылды" }),
			},
		},
		graph: {
			title: t({ ru: "Граф решения", en: "Decision graph", kk: "Шешім графы" }),
			hint: t({
				ru: "Слева направо: промпт → разбор → шаги плана → результат. Пунктир — перепланирование. Текущая операция подсвечена, время идёт на глазах.",
				en: "Left to right: prompt → understanding → plan steps → result. Dashed edges are replans. The operation in progress is highlighted and its time keeps counting.",
				kk: "Солдан оңға: промпт → талдау → жоспар қадамдары → нәтиже. Үзік сызық — қайта жоспарлау. Орындалып жатқан операция белгіленген, уақыты жүріп тұрады.",
			}),
			back: t({
				ru: "Все запросы",
				en: "All requests",
				kk: "Барлық сұраулар",
			}),
			notFound: t({
				ru: "Запрос не найден — возможно, его трассу уже удалили вместе с историей.",
				en: "Request not found — its trace may have been deleted with the history.",
				kk: "Сұрау табылмады — оның трассасы тарихпен бірге жойылған болуы мүмкін.",
			}),
			total: t({
				ru: insert("всего {{time}}"),
				en: insert("total {{time}}"),
				kk: insert("барлығы {{time}}"),
			}),
			replan: t({
				ru: "перепланирование",
				en: "replan",
				kk: "қайта жоспарлау",
			}),
		},
		nodeKind: {
			prompt: t({ ru: "Промпт", en: "Prompt", kk: "Промпт" }),
			translate: t({ ru: "Перевод", en: "Translation", kk: "Аударма" }),
			classify: t({
				ru: "Намерение",
				en: "Intent",
				kk: "Ниет",
			}),
			understand: t({
				ru: "Разбор запроса",
				en: "Understanding",
				kk: "Сұрауды талдау",
			}),
			action: t({ ru: "Шаг", en: "Step", kk: "Қадам" }),
			result: t({ ru: "Результат", en: "Result", kk: "Нәтиже" }),
		},
		nodeStatus: {
			done: t({ ru: "выполнено", en: "done", kk: "орындалды" }),
			running: t({ ru: "выполняется", en: "running", kk: "орындалуда" }),
			browser: t({ ru: "в браузере", en: "in the browser", kk: "браузерде" }),
			failed: t({ ru: "упало", en: "failed", kk: "сәтсіз" }),
			skipped: t({ ru: "пропущено", en: "skipped", kk: "өткізілді" }),
			diverged: t({
				ru: "эффекты разошлись",
				en: "effects diverged",
				kk: "әсерлер сәйкес келмеді",
			}),
			pending: t({ ru: "впереди", en: "ahead", kk: "алда" }),
			not_reached: t({ ru: "не дошли", en: "not reached", kk: "жетпеді" }),
			reached: t({
				ru: "цель достигнута",
				en: "goal reached",
				kk: "мақсатқа жетті",
			}),
			missed: t({
				ru: "цель не достигнута",
				en: "goal missed",
				kk: "мақсатқа жетпеді",
			}),
		},
		detail: {
			title: t({
				ru: "Подробности шага",
				en: "Step details",
				kk: "Қадам мәліметтері",
			}),
			pick: t({
				ru: "Нажмите на узел графа, чтобы увидеть аргументы, ответ и вызовы моделей.",
				en: "Click a node to see its arguments, answer and model calls.",
				kk: "Аргументтерді, жауапты және модель шақыруларын көру үшін граф түйінін басыңыз.",
			}),
			status: t({ ru: "Статус", en: "Status", kk: "Күйі" }),
			time: t({ ru: "Время", en: "Time", kk: "Уақыт" }),
			text: t({ ru: "Текст", en: "Text", kk: "Мәтін" }),
			intent: t({ ru: "Намерение", en: "Intent", kk: "Ниет" }),
			goal: t({ ru: "Цель плана", en: "Plan goal", kk: "Жоспар мақсаты" }),
			tool: t({ ru: "Тул браузера", en: "Browser tool", kk: "Браузер тулы" }),
			args: t({
				ru: "Аргументы вызова",
				en: "Call arguments",
				kk: "Шақыру аргументтері",
			}),
			browser: t({
				ru: "Ответ браузера",
				en: "Browser round trip",
				kk: "Браузер жауабы",
			}),
			answer: t({ ru: "Ответ тула", en: "Tool answer", kk: "Тул жауабы" }),
			expected: t({ ru: "Ожидалось", en: "Expected", kk: "Күтілген" }),
			effects: t({ ru: "Получено", en: "Observed", kk: "Алынған" }),
			changes: t({
				ru: "Изменил факты",
				en: "Changed facts",
				kk: "Өзгерген фактілер",
			}),
			plan: t({ ru: "План", en: "Plan", kk: "Жоспар" }),
			planCost: t({
				ru: insert("стоимость {{cost}}"),
				en: insert("cost {{cost}}"),
				kk: insert("құны {{cost}}"),
			}),
			alternatives: t({
				ru: "Не выбрано",
				en: "Not chosen",
				kk: "Таңдалмаған",
			}),
			error: t({ ru: "Ошибка", en: "Error", kk: "Қате" }),
			droppedSensors: t({
				ru: "Отброшенная запись входных фактов",
				en: "Dropped writes to input facts",
				kk: "Кіріс фактілерге жазу алынып тасталды",
			}),
			calls: t({
				ru: "Вызовы моделей",
				en: "Model calls",
				kk: "Модель шақырулары",
			}),
			noCalls: t({
				ru: "Вызовов моделей не было",
				en: "No model calls",
				kk: "Модель шақырулары болмады",
			}),
			tokens: t({
				ru: insert("{{input}} → {{output}} ток."),
				en: insert("{{input}} → {{output}} tok."),
				kk: insert("{{input}} → {{output}} ток."),
			}),
			attempts: t({
				ru: insert("{{count}} попытки, сбои: {{failed}}"),
				en: insert("{{count}} attempts, failed: {{failed}}"),
				kk: insert("{{count}} әрекет, сәтсіз: {{failed}}"),
			}),
			prompt: t({ ru: "Промпт", en: "Prompt", kk: "Промпт" }),
			response: t({
				ru: "Ответ модели (как пришёл)",
				en: "Raw model response",
				kk: "Модель жауабы (шикі)",
			}),
			english: t({ ru: "По-английски", en: "In English", kk: "Ағылшынша" }),
			tasks: t({ ru: "Задачи", en: "Tasks", kk: "Тапсырмалар" }),
			noItems: t({ ru: "без товаров", en: "no items", kk: "тауарсыз" }),
			reply: t({
				ru: "Ответ пользователю",
				en: "Reply to the user",
				kk: "Пайдаланушыға жауап",
			}),
			noReply: t({
				ru: "Ответа нет (его сообщение уже удалено или запрос не дошёл до ответа).",
				en: "No reply (its message was already removed, or the request never got that far).",
				kk: "Жауап жоқ (хабарламасы жойылған немесе сұрау жауапқа жетпеді).",
			}),
		},
	},
} satisfies Dictionary;

export default flowContent;
