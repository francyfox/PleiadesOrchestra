import { type Dictionary, insert, t } from "intlayer";

const channelsContent = {
	key: "channels",
	content: {
		title: t({ ru: "Каналы", en: "Channels", kk: "Арналар" }),
		columns: {
			channel: t({ ru: "Канал", en: "Channel", kk: "Арна" }),
			kind: t({ ru: "Тип", en: "Type", kk: "Түрі" }),
			access: t({ ru: "Доступ", en: "Access", kk: "Қолжетімділік" }),
			origins: t({ ru: "URL сайта", en: "Site URLs", kk: "Сайт URL-дары" }),
			publishableKey: t({
				ru: "Ключ (pk_)",
				en: "Key (pk_)",
				kk: "Кілт (pk_)",
			}),
			catalogLanguage: t({
				ru: "Язык каталога",
				en: "Catalog language",
				kk: "Каталог тілі",
			}),
			created: t({ ru: "Создан", en: "Created", kk: "Құрылған" }),
			plan: t({ ru: "Тариф", en: "Plan", kk: "Тариф" }),
			owner: t({ ru: "Владелец", en: "Owner", kk: "Иесі" }),
		},
		staffOwner: t({ ru: "staff", en: "staff", kk: "staff" }),
		planUntil: t({
			ru: insert("{{plan}} · до {{date}}"),
			en: insert("{{plan}} · until {{date}}"),
			kk: insert("{{plan}} · {{date}} дейін"),
		}),
		accessMode: {
			whitelist: t({ ru: "Белый список", en: "Whitelist", kk: "Ақ тізім" }),
			open: t({ ru: "Открытый", en: "Open", kk: "Ашық" }),
		},
		disabled: t({ ru: "отключён", en: "disabled", kk: "өшірілген" }),
		edit: t({ ru: "Изменить", en: "Edit", kk: "Өзгерту" }),
		enable: t({ ru: "Включить", en: "Enable", kk: "Қосу" }),
		disable: t({ ru: "Отключить", en: "Disable", kk: "Өшіру" }),
		rotateKeys: t({ ru: "Новые ключи", en: "New keys", kk: "Жаңа кілттер" }),
		rotateConfirm: {
			title: t({
				ru: insert("Выпустить новые ключи для «{{name}}»?"),
				en: insert("Issue new keys for “{{name}}”?"),
				kk: insert("«{{name}}» үшін жаңа кілттер шығару керек пе?"),
			}),
			description: t({
				ru: "Старые ключи перестанут работать сразу же. Секретный ключ будет показан один раз.",
				en: "The old keys stop working immediately. The secret key is shown only once.",
				kk: "Ескі кілттер бірден жұмысын тоқтатады. Құпия кілт бір рет қана көрсетіледі.",
			}),
		},
		empty: t({ ru: "Каналов нет", en: "No channels", kk: "Арналар жоқ" }),
		keys: {
			title: t({
				ru: insert("Ключи канала «{{channel}}»"),
				en: insert("Keys of channel “{{channel}}”"),
				kk: insert("«{{channel}}» арнасының кілттері"),
			}),
			once: t({
				ru: "Секретный ключ показывается один раз — сохраните его сейчас.",
				en: "The secret key is shown only once — save it now.",
				kk: "Құпия кілт бір рет қана көрсетіледі — оны қазір сақтаңыз.",
			}),
			publishable: t({
				ru: "Публичный ключ (pk_…)",
				en: "Public key (pk_…)",
				kk: "Жария кілт (pk_…)",
			}),
			publishableHint: t({
				ru: "Для страницы сайта: атрибут publishable-key у <pleiades-chat>. Его видят все посетители — это нормально.",
				en: "For the site's page: the publishable-key attribute of <pleiades-chat>. Every visitor can see it — that's fine.",
				kk: "Сайт бетіне арналған: <pleiades-chat> тегінің publishable-key атрибуты. Оны барлық келушілер көреді — бұл қалыпты.",
			}),
			secret: t({
				ru: "Секретный ключ (sk_…)",
				en: "Secret key (sk_…)",
				kk: "Құпия кілт (sk_…)",
			}),
			secretHint: t({
				ru: "Только для сервера сайта (вызов identify). Никогда не кладите его в страницу, в переменные VITE_… или в приложение.",
				en: "For the site's server only (the identify call). Never put it in a page, a VITE_… variable or an app.",
				kk: "Тек сайт серверіне арналған (identify шақыруы). Оны ешқашан бетке, VITE_… айнымалыларына немесе қолданбаға салмаңыз.",
			}),
		},
		create: {
			title: t({
				ru: "Новый веб-канал",
				en: "New web channel",
				kk: "Жаңа веб-арна",
			}),
			hint: t({
				ru: "Канал — любая точка входа: сайт, Telegram, Discord, Slack, CLI и т. д. Telegram и CLI создаются миграцией оркестратора. Каналы не удаляются — только отключаются.",
				en: "A channel is any entry point: a website, Telegram, Discord, Slack, CLI, etc. Telegram and CLI are created by an orchestrator migration. Channels are never deleted — only disabled.",
				kk: "Арна — кез келген кіру нүктесі: сайт, Telegram, Discord, Slack, CLI және т.б. Telegram мен CLI оркестратор миграциясымен құрылады. Арналар жойылмайды — тек өшіріледі.",
			}),
			name: t({ ru: "Название", en: "Name", kk: "Атауы" }),
		},
		embed: {
			action: t({
				ru: "Код для сайта",
				en: "Embed code",
				kk: "Сайтқа арналған код",
			}),
			title: t({
				ru: insert("Виджет на сайт «{{name}}»"),
				en: insert("Widget for “{{name}}”"),
				kk: insert("«{{name}}» сайтына виджет"),
			}),
			description: t({
				ru: "Вставьте этот код на страницы сайта. В него попадает только публичный ключ.",
				en: "Paste this into your site's pages. Only the public key goes into it.",
				kk: "Бұл кодты сайт беттеріне қойыңыз. Оған тек жария кілт кіреді.",
			}),
			agentUrl: t({
				ru: "Адрес оркестратора",
				en: "Orchestrator URL",
				kk: "Оркестратор мекенжайы",
			}),
			agentUrlHint: t({
				ru: "Публичный https-адрес, по которому браузеры посетителей достучатся до оркестратора.",
				en: "The public https URL your visitors' browsers can reach the orchestrator at.",
				kk: "Келушілер браузері оркестраторға қосыла алатын жария https мекенжайы.",
			}),
			scriptUrl: t({
				ru: "Адрес скрипта виджета",
				en: "Widget script URL",
				kk: "Виджет скриптінің мекенжайы",
			}),
			scriptUrlHint: t({
				ru: "Где сайт будет отдавать файл pleiades-widget.js (свой хостинг или CDN).",
				en: "Where the site will serve pleiades-widget.js from (your hosting or a CDN).",
				kk: "Сайт pleiades-widget.js файлын қайдан беретіні (өз хостингіңіз немесе CDN).",
			}),
			method: t({
				ru: "Способ подключения",
				en: "Installation method",
				kk: "Қосу тәсілі",
			}),
			install: t({
				ru: "Команда установки",
				en: "Install command",
				kk: "Орнату командасы",
			}),
			snippet: t({ ru: "Код", en: "Code", kk: "Код" }),
			copy: t({
				ru: "Скопировать код",
				en: "Copy the code",
				kk: "Кодты көшіру",
			}),
			publicOnly: t({
				ru: "Секретный ключ сюда не вставляют никогда — он только для сервера сайта.",
				en: "Never paste the secret key here — it is for the site's server only.",
				kk: "Құпия кілтті мұнда ешқашан қоспаңыз — ол тек сайт серверіне арналған.",
			}),
			origins: t({
				ru: insert(
					"Разрешённые URL канала: {{origins}}. Сайт должен открываться с одного из них.",
				),
				en: insert(
					"The channel's allowed URLs: {{origins}}. The site must be served from one of them.",
				),
				kk: insert(
					"Арнаның рұқсат етілген URL-дары: {{origins}}. Сайт солардың бірінен ашылуы керек.",
				),
			}),
			noOrigins: t({
				ru: "У канала нет разрешённых URL — виджет будет отклонён. Добавьте адрес сайта через «Изменить».",
				en: "This channel has no allowed URLs, so the widget will be refused. Add the site's address via “Edit”.",
				kk: "Арнада рұқсат етілген URL-дар жоқ — виджет қабылданбайды. Сайт мекенжайын «Өзгерту» арқылы қосыңыз.",
			}),
		},
		editTitle: t({
			ru: insert("Канал «{{name}}»"),
			en: insert("Channel “{{name}}”"),
			kk: insert("«{{name}}» арнасы"),
		}),
		originsFormat: t({
			ru: "Каждый URL с новой строки: схема, хост и порт, без пути и слэша в конце (https://shop.example.com)",
			en: "One URL per line: scheme, host and port, no path or trailing slash (https://shop.example.com)",
			kk: "Әр URL жаңа жолдан: схема, хост және порт, жолсыз және соңғы слэшсіз (https://shop.example.com)",
		}),
		allowedOrigins: t({
			ru: "Разрешённые URL сайта (каждый с новой строки)",
			en: "Allowed site URLs (each on a new line)",
			kk: "Рұқсат етілген сайт URL-дары (әрқайсысы жаңа жолдан)",
		}),
		catalogLanguage: t({
			ru: "Язык каталога",
			en: "Catalog language",
			kk: "Каталог тілі",
		}),
		sections: {
			main: t({
				ru: "Основное",
				en: "Main",
				kk: "Негізгі",
			}),
			behaviour: t({
				ru: "Поведение",
				en: "Behaviour",
				kk: "Мінез-құлық",
			}),
			limits: t({
				ru: "Лимиты",
				en: "Limits",
				kk: "Шектеулер",
			}),
		},
		limits: {
			expires: t({
				ru: "Действует до",
				en: "Valid until",
				kk: "Дейін жарамды",
			}),
			expiresHint: t({
				ru: "После этой даты ключ канала перестаёт отвечать. Пусто — без срока.",
				en: "After this date the channel's key stops answering. Empty means no end date.",
				kk: "Осы күннен кейін арна кілті жауап бермейді. Бос болса — мерзімсіз.",
			}),
			spend: t({
				ru: "Лимиты расходов на модели",
				en: "Model spend limits",
				kk: "Модель шығындарының шектері",
			}),
			hint: t({
				ru: "Сколько канал может потратить на модели. «Навсегда» — один бюджет на всё время; «каждые N часов/дней» — обнуляется по периодам, считая с 00:00 UTC. Исчерпан лимит канала — канал не отвечает; исчерпан лимит посетителя — не отвечает только ему. Анонимный посетитель, стёрший данные сайта, считается новым, поэтому держите и общий лимит. Изменённый лимит считается заново. Модели без известной цены не учитываются.",
				en: "How much the channel may spend on models. “All time” is one budget; “every N hours/days” restarts each period, counted from 00:00 UTC. A used-up channel limit stops the channel; a used-up visitor limit stops only that visitor. An anonymous visitor who clears the site's data counts as new, so keep a channel limit too. A changed limit starts counting again. Models with no known price are not counted.",
				kk: "Арна модельдерге қанша жұмсай алады. «Барлық уақытқа» — бір бюджет; «әр N сағат/күн» — әр кезеңде, 00:00 UTC-тен бастап жаңарады. Арна шегі біткенде арна жауап бермейді; келуші шегі біткенде тек соған жауап бермейді. Сайт деректерін өшірген аноним келуші жаңа болып саналады, сондықтан арна шегін де қойыңыз. Өзгертілген шек қайта саналады. Бағасы белгісіз модельдер есептелмейді.",
			}),
			add: t({
				ru: "Добавить лимит",
				en: "Add limit",
				kk: "Шек қосу",
			}),
			remove: t({
				ru: "Удалить лимит",
				en: "Remove limit",
				kk: "Шекті жою",
			}),
			amount: t({
				ru: "Сумма, USD",
				en: "Amount, USD",
				kk: "Сома, USD",
			}),
			period: t({
				ru: "Период",
				en: "Period",
				kk: "Кезең",
			}),
			every: t({
				ru: "Длина периода",
				en: "Period length",
				kk: "Кезең ұзақтығы",
			}),
			who: t({
				ru: "На кого действует",
				en: "Applies to",
				kk: "Кімге қолданылады",
			}),
			wholeChannel: t({
				ru: "на весь канал",
				en: "whole channel",
				kk: "бүкіл арнаға",
			}),
			perVisitor: t({
				ru: "на посетителя",
				en: "per visitor",
				kk: "әр келушіге",
			}),
			forever: t({
				ru: "навсегда",
				en: "all time",
				kk: "барлық уақытқа",
			}),
			everyHours: t({
				ru: "каждые, часов",
				en: "every, hours",
				kk: "әр, сағат",
			}),
			everyDays: t({
				ru: "каждые, дней",
				en: "every, days",
				kk: "әр, күн",
			}),
			invalid: t({
				ru: "Сумма должна быть больше нуля, период — целое число",
				en: "The amount must be above zero, the period a whole number",
				kk: "Сома нөлден үлкен, кезең бүтін сан болуы керек",
			}),
			spent: insert(
				t({
					ru: "Израсходовано: {{spent}}",
					en: "Spent: {{spent}}",
					kk: "Жұмсалды: {{spent}}",
				}),
			),
		},
		catalogLanguageHint: t({
			ru: "Код языка, на котором на сайте написаны названия товаров (en, ru, kk…). Поисковый запрос уходит в тул сайта именно на нём, что бы ни написал покупатель.",
			en: "Language code of the product names on the site (en, ru, kk…). The search query reaches the site's tool in exactly that language, whatever the shopper typed.",
			kk: "Сайттағы тауар атаулары жазылған тілдің коды (en, ru, kk…). Іздеу сұрауы сатып алушы не жазса да, сайт тулына дәл осы тілде жіберіледі.",
		}),
		intentSets: {
			label: t({
				ru: "Наборы намерений",
				en: "Intent sets",
				kk: "Ниет жиынтықтары",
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
			clear: t({
				ru: "Очистить наборы",
				en: "Clear sets",
				kk: "Жиынтықтарды тазалау",
			}),
			remove: t({
				ru: insert("Убрать {{label}}"),
				en: insert("Remove {{label}}"),
				kk: insert("{{label}} алып тастау"),
			}),
			hint: t({
				ru: "По умолчанию набора нет: сообщение выбирает инструмент сайта. Набор только добавляет порядок шагов и защиту опасных действий, ничего не скрывает.",
				en: "No set by default: the message picks one of the site's tools. A set only adds the order of steps and a guard on dangerous actions, it hides nothing.",
				kk: "Әдепкіде жиынтық жоқ: хабарлама сайттың құралын таңдайды. Жиынтық тек қадамдар тәртібін және қауіпті әрекеттерден қорғауды қосады, ештеңені жасырмайды.",
			}),
		},
		severalTasks: {
			label: t({
				ru: "Несколько задач в одном сообщении",
				en: "Several tasks in one message",
				kk: "Бір хабарламада бірнеше тапсырма",
			}),
			hint: t({
				ru: "delta раскладывает «найди X и добавь Y» на задачи и выполняет их по очереди, даже без набора намерений (тогда задачи читаются как в наборе shop). С набором это включено всегда. Каждое такое сообщение — лишний вызов delta.",
				en: "delta splits «find X and add Y» into tasks and runs them in turn, even without intent sets (the tasks are then read as in the shop set). With a set this is always on. Every such message costs one more delta call.",
				kk: "delta «X тауып, Y қос» сияқты хабарламаны тапсырмаларға бөліп, кезекпен орындайды, ниет жиынтығы болмаса да (онда тапсырмалар shop жиынтығындағыдай оқылады). Жиынтық болса, бұл әрқашан қосулы. Әр осындай хабарлама delta-ға тағы бір шақыру.",
			}),
		},
		persona: {
			action: t({ ru: "Персона бота", en: "Bot persona", kk: "Бот персонасы" }),
			title: t({
				ru: insert("Персона канала «{{name}}»"),
				en: insert("Persona of channel “{{name}}”"),
				kk: insert("«{{name}}» арнасының персонасы"),
			}),
			hint: t({
				ru: "Поля уже заполнены стандартными значениями — меняйте только то, что нужно. Остальное подхватит будущие улучшения стандарта. Правила в конце промпта (не выдумывать, формат ответа) фиксированы и не редактируются.",
				en: "The fields are prefilled with the standard values: change only what you need, the rest follows future improvements of the standard. The rules at the end of the prompt (never invent, reply format) are fixed and cannot be edited.",
				kk: "Өрістер стандартты мәндермен толтырылған: тек керегін өзгертіңіз, қалғаны стандарттың болашақ жақсартуларын алады. Промпт соңындағы ережелер (ойдан шығармау, жауап форматы) бекітілген және өзгертілмейді.",
			}),
			instructions: t({
				ru: "Роль и поведение",
				en: "Role and behaviour",
				kk: "Рөл және мінез-құлық",
			}),
			instructionsHint: t({
				ru: "Свободный текст, можно в несколько строк (до 2000 символов). Идёт перед фиксированными правилами и не может их изменить.",
				en: "Free text, may span several lines (up to 2000 characters). It comes before the fixed rules and cannot change them.",
				kk: "Еркін мәтін, бірнеше жол болуы мүмкін (2000 таңбаға дейін). Бекітілген ережелердің алдында тұрады және оларды өзгерте алмайды.",
			}),
			resetToStandard: t({
				ru: "Сбросить к стандартному",
				en: "Reset to standard",
				kk: "Стандартқа қайтару",
			}),
			previewTitle: t({
				ru: "Итоговый промпт (только чтение)",
				en: "Resulting prompt (read-only)",
				kk: "Қорытынды промпт (тек оқу)",
			}),
			fixedBadge: t({
				ru: "Фиксировано, не редактируется",
				en: "Fixed, not editable",
				kk: "Бекітілген, өзгертілмейді",
			}),
			botName: t({ ru: "Имя бота", en: "Bot name", kk: "Бот аты" }),
			tone: t({ ru: "Тон", en: "Tone", kk: "Тон" }),
			toneHint: t({
				ru: "Например: вежливый, коротко, на «вы».",
				en: "For example: polite, brief, formal.",
				kk: "Мысалы: сыпайы, қысқа, «сіз» деп.",
			}),
			defaultLang: t({
				ru: "Язык ответов",
				en: "Reply language",
				kk: "Жауап тілі",
			}),
			defaultLangHint: t({
				ru: "Код языка (ru, en, kk…). Пусто — отвечать на языке посетителя.",
				en: "Language code (ru, en, kk…). Empty means the visitor's own language.",
				kk: "Тіл коды (ru, en, kk…). Бос болса — келушінің тілінде жауап береді.",
			}),
			greeting: t({ ru: "Приветствие", en: "Greeting", kk: "Сәлемдесу" }),
			forbiddenTopics: t({
				ru: "Запрещённые темы (по одной в строке)",
				en: "Forbidden topics (one per line)",
				kk: "Тыйым салынған тақырыптар (әр жолға біреуден)",
			}),
			handoffContact: t({
				ru: "Контакт для эскалации",
				en: "Handoff contact",
				kk: "Эскалация байланысы",
			}),
			handoffContactHint: t({
				ru: "Куда бот отправляет посетителя, когда не может помочь: почта, телефон, ссылка.",
				en: "Where the bot sends the visitor when it cannot help: an email, phone or link.",
				kk: "Бот көмектесе алмаған кезде келушіні қайда бағыттайды: пошта, телефон немесе сілтеме.",
			}),
			loading: t({ ru: "Загрузка…", en: "Loading…", kk: "Жүктелуде…" }),
		},
		errors: {
			invalid_language: t({
				ru: "Язык — это код из двух букв (en, ru, kk) или с регионом (pt-BR), а не название",
				en: "Language is a two-letter code (en, ru, kk), optionally with a region (pt-BR), not a name",
				kk: "Тіл — екі әріптен тұратын код (en, ru, kk) немесе аймақпен (pt-BR), атауы емес",
			}),
			invalid_channel: t({
				ru: "Название обязательно",
				en: "Name is required",
				kk: "Атауы міндетті",
			}),
		},
	},
} satisfies Dictionary;

export default channelsContent;
