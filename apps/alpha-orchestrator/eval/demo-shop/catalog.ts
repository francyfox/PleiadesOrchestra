// Copied from the shalotts repo (src/lib/home/shop/catalog.ts, 2026-12-12); re-copy when the demo changes.
/** Made-up swimming and diving gear of the demo shop. Prices are whole US dollars. */

export type ArtKind =
	| "wetsuit"
	| "rashguard"
	| "swimsuit"
	| "trunks"
	| "mask"
	| "snorkel"
	| "fins"
	| "computer"
	| "boot"
	| "goggles"
	| "cap"
	| "kickboard"
	| "towel"
	| "drybag"
	| "backpack";

export interface VariantValue {
	value: string;
	/** Added to the product's price (and to its regular price). */
	extra?: number;
	/** CSS colour of a swatch, for colour attributes. */
	swatch?: string;
	soldOut?: boolean;
}

export interface Variant {
	name: string;
	values: VariantValue[];
}

export interface Product {
	id: number;
	name: string;
	brand: string;
	category: string;
	art: ArtKind;
	/** Path of the product photo under `static/`; without one the drawing of `art` is shown. */
	photo?: string;
	price: number;
	/** Price before the discount; equal to `price` when there is none. */
	regular: number;
	rating: number;
	reviews: number;
	sku: string;
	stock: number;
	specs: Record<string, string>;
	variants: Variant[];
}

const color = (...values: VariantValue[]): Variant => ({
	name: "Color",
	values,
});
const sizes = (list: string, ...soldOut: string[]): Variant => ({
	name: "Size",
	values: list
		.split(" ")
		.map((value) => ({ value, soldOut: soldOut.includes(value) })),
});
const BLACK: VariantValue = { value: "Black", swatch: "#1f2a33" };
const AQUA: VariantValue = { value: "Aqua", swatch: "#37b6c4" };
const CORAL: VariantValue = { value: "Coral", swatch: "#ee7a66" };
const LIME: VariantValue = { value: "Lime", swatch: "#b9d75a" };
const LETTERS = "XS S M L XL";

type Row = [
	name: string,
	brand: string,
	category: string,
	art: ArtKind,
	price: number,
	regular: number,
	rating: number,
	reviews: number,
	stock: number,
	specs: Record<string, string>,
	variants: Variant[],
];

const ROWS: Row[] = [
	[
		"Reef Full Wetsuit 3 mm",
		"Deep",
		"Wetsuits",
		"wetsuit",
		189,
		249,
		4.8,
		312,
		5,
		{ Neoprene: "3 mm", Zip: "back" },
		[sizes(LETTERS, "XS")],
	],
	[
		"Lagoon Shorty Wetsuit",
		"Deep",
		"Wetsuits",
		"wetsuit",
		99,
		129,
		4.6,
		540,
		18,
		{ Neoprene: "2 mm", Zip: "front" },
		[sizes(LETTERS)],
	],
	[
		"Wave Rash Guard",
		"Tide",
		"Swimwear",
		"rashguard",
		39,
		49,
		4.4,
		861,
		22,
		{ "Sun protection": "UPF 50+", Fit: "slim" },
		[sizes(LETTERS), color(AQUA, BLACK, CORAL)],
	],
	[
		"Coral One-Piece Swimsuit",
		"Tide",
		"Swimwear",
		"swimsuit",
		49,
		65,
		4.7,
		612,
		12,
		{ Fabric: "chlorine resistant", Back: "open" },
		[sizes(LETTERS, "XL"), color(CORAL, BLACK)],
	],
	[
		"Drift Swim Trunks",
		"Tide",
		"Swimwear",
		"trunks",
		29,
		29,
		4.3,
		1210,
		41,
		{ Fabric: "quick dry", Pockets: "2" },
		[sizes(LETTERS), color(AQUA, BLACK, LIME)],
	],
	[
		"Clearwater Diving Mask",
		"Deep",
		"Diving",
		"mask",
		45,
		59,
		4.7,
		934,
		26,
		{ Lens: "tempered glass", Skirt: "silicone" },
		[color(BLACK, AQUA)],
	],
	[
		"Dry Top Snorkel",
		"Deep",
		"Diving",
		"snorkel",
		25,
		25,
		4.2,
		468,
		33,
		{ Valve: "purge", Top: "dry" },
		[color(BLACK, AQUA, LIME)],
	],
	[
		"Glide Long Fins",
		"Deep",
		"Diving",
		"fins",
		79,
		99,
		4.5,
		287,
		9,
		{ Blade: "long", Heel: "closed" },
		[sizes("36-37 38-39 40-41 42-43 44-45", "36-37"), color(BLACK, AQUA)],
	],
	[
		"Abyss Dive Computer",
		"Abyss",
		"Diving",
		"computer",
		249,
		299,
		4.8,
		156,
		4,
		{ "Depth rating": "100 m", Battery: "2 years" },
		[],
	],
	[
		"Neoprene Dive Boots",
		"Deep",
		"Diving",
		"boot",
		42,
		42,
		4.1,
		198,
		0,
		{ Neoprene: "5 mm", Sole: "rubber" },
		[sizes("38 39 40 41 42 43")],
	],
	[
		"Racer Swim Goggles",
		"Lane",
		"Pool",
		"goggles",
		19,
		25,
		4.6,
		2210,
		80,
		{ Coating: "anti-fog", "UV filter": "yes" },
		[color(AQUA, BLACK, CORAL)],
	],
	[
		"Silicone Swim Cap",
		"Lane",
		"Pool",
		"cap",
		9,
		9,
		4.4,
		1740,
		95,
		{ Material: "silicone", Size: "one size" },
		[color(BLACK, AQUA, CORAL, LIME)],
	],
	[
		"Float Kickboard",
		"Lane",
		"Pool",
		"kickboard",
		22,
		29,
		4.3,
		402,
		17,
		{ Material: "EVA foam", Length: "43 cm" },
		[],
	],
	[
		"Quick-Dry Towel",
		"Shore",
		"Bags & towels",
		"towel",
		24,
		32,
		4.5,
		880,
		52,
		{ Material: "microfibre", Size: "160×80 cm" },
		[color(AQUA, CORAL)],
	],
	[
		"Dry Bag 20 L",
		"Shore",
		"Bags & towels",
		"drybag",
		35,
		35,
		4.6,
		655,
		29,
		{ Volume: "20 l", Seal: "roll top" },
		[color(AQUA, BLACK, LIME)],
	],
	[
		"Mesh Gear Backpack",
		"Shore",
		"Bags & towels",
		"backpack",
		55,
		69,
		4.4,
		233,
		6,
		{ Volume: "45 l", Material: "mesh" },
		[],
	],
];

export const PRODUCTS: Product[] = ROWS.map(
	(
		[
			name,
			brand,
			category,
			art,
			price,
			regular,
			rating,
			reviews,
			stock,
			specs,
			variants,
		],
		index,
	) => ({
		id: 101 + index,
		name,
		brand,
		category,
		art,
		price,
		regular,
		rating,
		reviews,
		stock,
		specs,
		variants,
		sku: `${brand.slice(0, 3).toUpperCase()}-${101 + index}`,
	}),
);

export const CATEGORIES = [
	...new Set(PRODUCTS.map((product) => product.category)),
];

export const COUPONS: Record<string, number> = { SAVE10: 10 };

export const discountOf = (product: Product) =>
	Math.round((1 - product.price / product.regular) * 100);
