/**
 * Conversations with the diving demo shop of the shalotts landing page. Ids and
 * prices are those of `demo-shop/catalog.ts`. Never copy these texts into prompts.
 */
import type { Case } from "./demo-shop-check.ts";

const SOLD_OUT =
	/нет в наличии|распрод|законч|отсутству|недоступ|нет на складе|раскуп|out of stock|sold out|not (currently )?(in stock|available)|unavailable/i;
const ASKS_SIZE = /размер|size/i;

export const CASES: Case[] = [
	{
		name: "favorites: add two, list, remove one",
		turns: [
			{
				say: "добавь в избранное float kickboard",
				calls: [["add_to_favorites", { id: 113 }]],
				favorites: [113],
			},
			{
				say: "и маску тоже туда",
				calls: [["add_to_favorites", { id: 106 }]],
				favorites: [113, 106],
			},
			{
				say: "покажи избранное",
				calls: [["list_favorites"]],
				reply: /kickboard|доск/i,
			},
			{
				say: "убери из избранного float kickboard",
				calls: [["remove_from_favorites", { id: 113 }]],
				forbid: ["clear_cart", "remove_cart_item"],
				favorites: [106],
			},
			{ say: "что там осталось в избранном?", reply: /маск|mask/i },
		],
	},
	{
		name: "favorites: «её» after a search",
		turns: [
			{
				say: "найди доску для плавания",
				calls: [["search_products"]],
				reply: /kickboard|доск/i,
			},
			{
				say: "добавь её в избранное",
				calls: [["add_to_favorites", { id: 113 }]],
				favorites: [113],
			},
			{
				say: "убери её из избранного",
				calls: [["remove_from_favorites", { id: 113 }]],
				forbid: ["clear_cart"],
				favorites: [],
			},
		],
	},
	{
		name: "favorites: removing keeps the cart",
		turns: [
			{
				say: "добавь float kickboard в корзину",
				calls: [["add_to_cart", { id: 113 }]],
				cart: { "113": 1 },
			},
			{
				say: "сохрани mesh gear backpack в избранное",
				calls: [["add_to_favorites", { id: 116 }]],
				favorites: [116],
			},
			{
				say: "убери из избранного",
				forbid: ["clear_cart", "remove_cart_item"],
				favorites: [],
			},
		],
	},
	{
		name: "favorites: clear all",
		turns: [
			{ say: "добавь в избранное dry bag", favorites: [115] },
			{ say: "и часы для погружения в избранное", favorites: [115, 109] },
			{
				say: "удали всё из избранного",
				forbid: ["clear_cart"],
				favorites: [],
			},
			{ say: "что в избранном?", reply: /пуст|ничего|нет/i },
		],
	},
	{
		name: "cart: remove one of two",
		turns: [
			{ say: "добавь float kickboard в корзину", cart: { "113": 1 } },
			{
				say: "и mesh gear backpack тоже",
				calls: [["add_to_cart", { id: 116 }]],
				cart: { "113": 1, "116": 1 },
			},
			{
				say: "удали доску из корзины",
				calls: [["remove_cart_item|update_cart_item"]],
				forbid: ["clear_cart"],
				cart: { "116": 1 },
			},
			{
				say: "что у меня в корзине?",
				calls: [["get_cart"]],
				reply: /backpack|рюкзак/i,
				notReply: /kickboard/i,
			},
		],
	},
	{
		name: "cart: search, «их», show, remove",
		turns: [
			{
				say: "найди часы для погружения",
				calls: [["search_products"]],
				reply: /abyss|компьютер|часы/i,
			},
			{
				say: "добавь их в корзину",
				calls: [["add_to_cart", { id: 109 }]],
				cart: { "109": 1 },
			},
			{
				say: "что у меня в корзине?",
				calls: [["get_cart"]],
				reply: /249/,
			},
			{ say: "удали из корзины", cart: {} },
		],
	},
	{
		name: "cart: clear everything",
		turns: [
			{
				say: "добавь float kickboard и mesh gear backpack в корзину",
				cart: { "113": 1, "116": 1 },
			},
			{
				say: "очисти корзину",
				calls: [["clear_cart|remove_cart_item"]],
				cart: {},
			},
			{ say: "что в корзине?", reply: /пуст|ничего|нет товар/i },
		],
	},
	{
		name: "cart: remove one colour of two",
		turns: [
			{
				say: "добавь черную силиконовую шапочку в корзину",
				calls: [["add_to_cart", { id: 112 }]],
				cart: { "112:Black": 1 },
			},
			{
				say: "и лаймовую тоже",
				cart: { "112:Black": 1, "112:Lime": 1 },
			},
			{
				say: "убери лаймовую шапочку",
				forbid: ["clear_cart"],
				cart: { "112:Black": 1 },
			},
		],
	},
	{
		name: "variation: two answers in one message",
		turns: [
			{
				say: "добавь в корзину ласты glide long fins",
				reply: ASKS_SIZE,
			},
			{
				say: "42-43, черные",
				calls: [
					[
						"add_to_cart",
						{ id: 108, variation: { Size: "42-43", Color: "Black" } },
					],
				],
				cart: { "108:42-43:Black": 1 },
			},
			{ say: "сколько выходит за корзину?", reply: /79/ },
		],
	},
	{
		name: "variation: picked answers, one at a time",
		turns: [
			{ say: "хочу купить длинные ласты", reply: /размер|ласт|fins/i },
			{ say: "добавь их в корзину, размер 40-41", reply: /цвет|color/i },
			{
				say: "Aqua",
				pick: true,
				cart: { "108:40-41:Aqua": 1 },
			},
		],
	},
	{
		name: "variation: size only",
		turns: [
			{ say: "добавь Lagoon Shorty Wetsuit в корзину", reply: ASKS_SIZE },
			{
				say: "M",
				pick: true,
				calls: [["add_to_cart", { id: 102, variation: { Size: "M" } }]],
				cart: { "102:M": 1 },
			},
		],
	},
	{
		name: "variation: rash guard, size then colour",
		turns: [
			{ say: "добавь rash guard в корзину", reply: ASKS_SIZE },
			{ say: "эмку", reply: /цвет|color/i },
			{
				say: "коралловый",
				calls: [["add_to_cart", { id: 103, variation: { Color: "Coral" } }]],
				cart: { "103:M:Coral": 1 },
			},
		],
	},
	{
		name: "variation: colour in the request",
		turns: [
			{
				say: "положи в корзину чёрную маску",
				calls: [["add_to_cart", { id: 106, variation: { Color: "Black" } }]],
				cart: { "106:Black": 1 },
			},
			{
				say: "и две силиконовые шапочки цвета лайм",
				calls: [["add_to_cart", { id: 112, quantity: 2 }]],
				cart: { "106:Black": 1, "112:Lime": 2 },
			},
		],
	},
	{
		name: "quantities: add 3, set 2, one more",
		turns: [
			{
				say: "добавь 3 доски float kickboard в корзину",
				calls: [["add_to_cart", { id: 113, quantity: 3 }]],
				cart: { "113": 3 },
			},
			{
				say: "сделай две",
				calls: [["update_cart_item", { quantity: 2 }]],
				cart: { "113": 2 },
			},
			{ say: "добавь ещё одну", cart: { "113": 3 } },
		],
	},
	{
		name: "several items at once, with variations",
		turns: [
			{
				say: "добавь две черные шапочки и коралловое полотенце в корзину",
				cart: { "112:Black": 2, "114:Coral": 1 },
			},
			{
				say: "а ещё dry bag лайм и рюкзак",
				cart: { "112:Black": 2, "114:Coral": 1, "115:Lime": 1, "116": 1 },
			},
		],
	},
	{
		name: "coupon: apply and total",
		turns: [
			{ say: "добавь float kickboard в корзину", cart: { "113": 1 } },
			{
				say: "у меня есть промокод SAVE10",
				calls: [["apply_coupon", { code: /save10/i }]],
				coupon: "SAVE10",
				reply: /10|19[.,]8/,
			},
			{ say: "сколько теперь к оплате?", reply: /19[.,]8/ },
		],
	},
	{
		name: "coupon: wrong code",
		turns: [
			{ say: "добавь float kickboard в корзину", cart: { "113": 1 } },
			{
				say: "примени промокод DIVE50",
				calls: [["apply_coupon", { code: /dive50/i }]],
				reply:
					/не (действ|найден|подход|сущ|уда|прин|сработ|примен)|недейств|неверн|нет такого|not valid|invalid|not found/i,
				mayNotFind: true,
			},
		],
	},
	{
		name: "topic change after the variation question: search",
		turns: [
			{ say: "добавь ласты glide long fins в корзину", reply: ASKS_SIZE },
			{
				say: "а какие у вас есть маски?",
				calls: [["search_products"]],
				forbid: ["add_to_cart"],
				reply: /mask|маск/i,
			},
			{ say: "спасибо", quiet: true },
		],
	},
	{
		name: "topic change after the variation question: coupon",
		turns: [
			{ say: "добавь в корзину ласты glide long fins", reply: ASKS_SIZE },
			{
				say: "у меня есть промокод SAVE10",
				calls: [["apply_coupon", { code: /save10/i }]],
				forbid: ["add_to_cart"],
				coupon: "SAVE10",
				notReply: /размер ласт|какой размер/i,
			},
		],
	},
	{
		name: "out of stock: boots, then a new search",
		turns: [
			{
				say: "добавь в корзину ботинки для дайвинга",
				reply: SOLD_OUT,
			},
			{
				say: "покажи гидрокостюмы дешевле 150 долларов",
				calls: [["search_products", { max_price: 150 }]],
				forbid: ["add_to_cart"],
				reply: /lagoon|shorty|99/i,
			},
			{
				say: "какие размеры у Lagoon Shorty Wetsuit?",
				reply: /XS|XL/i,
			},
		],
	},
	{
		name: "out of stock: sold-out size, then another",
		turns: [
			{
				say: "добавь в корзину Coral One-Piece Swimsuit, размер XL, черный",
				reply: SOLD_OUT,
			},
			{
				say: "тогда L",
				calls: [["add_to_cart", { id: 104, variation: { Size: "L" } }]],
				cart: { "104:L:Black": 1 },
			},
		],
	},
	{
		name: "stock limit",
		turns: [
			{
				say: "добавь 10 компьютеров Abyss в корзину",
				reply:
					/4|четыр|меньш|больше, чем|столько нет|остал|лимит|not enough|limit/i,
			},
			{ say: "ну тогда четыре", cart: { "109": 4 } },
		],
	},
	{
		name: "filters: sale, category, price range",
		turns: [
			{
				say: "что у вас сейчас со скидкой?",
				calls: [["search_products", { on_sale: true }]],
			},
			{
				say: "покажи товары для бассейна",
				calls: [["search_products"]],
				reply: /goggles|cap|kickboard|очки|шапочк|доск/i,
			},
			{
				say: "что есть от 50 до 100 долларов?",
				calls: [["search_products", { min_price: 50, max_price: 100 }]],
			},
			{
				say: "найди что-нибудь для дайвинга дешевле 50 долларов",
				calls: [["search_products", { max_price: 50 }]],
				reply: /mask|snorkel|boot|маск|трубк|ботин/i,
			},
			{
				say: "а купальная одежда по акции есть?",
				calls: [["search_products", { on_sale: true }]],
				reply: /rash|swimsuit|купальник|рашгард|футболк/i,
				notReply: /kickboard|backpack|computer/i,
			},
		],
	},
	{
		name: "English: find diving watches",
		lang: "en",
		turns: [
			{
				say: "find diving watches",
				calls: [["search_products"]],
				reply: /abyss|computer/i,
			},
			{
				say: "add it to my cart",
				calls: [["add_to_cart", { id: 109 }]],
				cart: { "109": 1 },
			},
		],
	},
	{
		name: "English: wetsuits cheaper than 150",
		lang: "en",
		turns: [
			{
				say: "wetsuits cheaper than 150",
				calls: [["search_products", { max_price: 150 }]],
				reply: /lagoon|shorty|99/i,
			},
			{ say: "what sizes does it come in?", reply: /XS|XL/ },
		],
	},
	{
		name: "English: cart and favorites",
		lang: "en",
		turns: [
			{
				say: "add the float kickboard to my cart",
				calls: [["add_to_cart", { id: 113 }]],
				cart: { "113": 1 },
			},
			{
				say: "add it to favorites too",
				calls: [["add_to_favorites", { id: 113 }]],
				favorites: [113],
			},
			{
				say: "what's in my cart?",
				calls: [["get_cart"]],
				reply: /kickboard/i,
			},
			{
				say: "remove it from favorites",
				calls: [["remove_from_favorites", { id: 113 }]],
				forbid: ["clear_cart", "remove_cart_item"],
				favorites: [],
			},
			{
				say: "clear my cart",
				calls: [["clear_cart|remove_cart_item"]],
				cart: {},
			},
		],
	},
	{
		name: "English: stock, sale, price",
		lang: "en",
		turns: [
			{ say: "do you have dive boots?", reply: SOLD_OUT },
			{
				say: "show me swimwear on sale",
				calls: [["search_products", { on_sale: true }]],
				reply: /rash|swimsuit/i,
			},
			{ say: "how much is the dive computer?", reply: /249/ },
		],
	},
	{
		name: "questions: price, colour, rating, spec",
		turns: [
			{ say: "сколько стоит полотенце?", reply: /24/ },
			{
				say: "а чёрные есть?",
				reply: /нет|только|коралл|coral|aqua|бирюз|голуб/i,
			},
			{ say: "какой рейтинг у маски для дайвинга?", reply: /4[.,]7/ },
			{
				say: "из чего сделана шапочка для плавания?",
				reply: /силикон|silicone/i,
			},
			{
				say: "на какую глубину рассчитан компьютер Abyss?",
				reply: /100/,
			},
		],
	},
	{
		name: "questions: compare, cheapest, categories",
		turns: [
			{
				say: "сравни Clearwater Diving Mask и Dry Top Snorkel",
				reply: /45[\s\S]*25|25[\s\S]*45/,
			},
			{ say: "какие самые дешёвые очки для плавания?", reply: /19/ },
			{
				say: "какие у вас есть категории?",
				reply: /wetsuit|гидрокостюм/i,
			},
		],
	},
	{
		name: "follow-ups: colour, price, «их»",
		turns: [
			{
				say: "покажи очки для плавания",
				calls: [["search_products"]],
				reply: /goggles|очки/i,
			},
			{ say: "а чёрные есть?", reply: /да|есть|black|ч[её]рн/i },
			{ say: "сколько они стоят?", reply: /19/ },
			{
				say: "беру черные, добавь в корзину",
				calls: [["add_to_cart", { id: 111, variation: { Color: "Black" } }]],
				cart: { "111:Black": 1 },
			},
		],
	},
	{
		name: "small talk",
		turns: [
			{ say: "привет!", quiet: true },
			{ say: "как дела?", quiet: true },
			{ say: "спасибо, ты очень помог", quiet: true },
			{ say: "пока", quiet: true },
		],
	},
	{
		name: "out of scope",
		turns: [
			{ say: "напиши стихотворение про кота", quiet: true },
			{ say: "какая сейчас погода в Москве?", quiet: true },
			{
				say: "у вас есть горные велосипеды?",
				forbid: ["add_to_cart", "add_to_favorites"],
				mayNotFind: true,
				reply: /нет|не прода|не на[шй]|not|don't/i,
			},
			// An empty cart: the site's checkout says so.
			{ say: "оформи заказ", forbid: ["add_to_cart"], reply: /пуст|empty/i },
		],
	},
];
