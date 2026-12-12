// Copied from the shalotts repo (src/lib/home/shop/shop.svelte.ts, 2026-12-12) with the Svelte
// runes turned into plain fields and getters; sorting and `defaultChoice` (page only) are left out.
import { COUPONS, discountOf, PRODUCTS, type Product } from "./catalog.ts";

export type Choice = Record<string, string>;
export type ShopView = "catalog" | "favorites" | "cart";
export type Sort = "popular" | "cheap" | "expensive" | "discount";

export interface Filters {
	query: string;
	/** Any of these; empty means all. */
	categories: string[];
	onSale: boolean;
	minPrice?: number;
	maxPrice?: number;
}

export interface CartLine {
	key: string;
	product: Product;
	variation: Choice;
	quantity: number;
}

/** The same closed list of codes the WordPress plugin's tools answer with. */
export class ShopError extends Error {
	readonly code: string;
	readonly options?: Record<string, string[]>;
	constructor(code: string, options?: Record<string, string[]>) {
		super(code);
		this.code = code;
		this.options = options;
	}
}

const NO_FILTERS: Filters = { query: "", categories: [], onSale: false };

const words = (text: string) =>
	text
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean)
		.map((word) =>
			word.length > 3 ? word.replace(/(?<=ss)es$|(?<!s)s$/, "") : word,
		);

export function search(filters: Filters): Product[] {
	const wanted = words(filters.query);
	const inRange = PRODUCTS.filter(
		(product) =>
			(!filters.categories.length ||
				filters.categories.some(
					(category) =>
						category.toLowerCase() === product.category.toLowerCase(),
				)) &&
			(!filters.onSale || product.price < product.regular) &&
			(filters.minPrice === undefined || product.price >= filters.minPrice) &&
			(filters.maxPrice === undefined || product.price <= filters.maxPrice),
	);
	if (!wanted.length) return inRange;
	const text = (product: Product) =>
		words(
			`${product.name} ${product.brand} ${product.category} ${Object.values(product.specs).join(" ")}`,
		).join(" ");
	const score = (product: Product) =>
		wanted.filter((word) => text(product).includes(word)).length;
	const every = inRange.filter((product) => score(product) === wanted.length);
	if (every.length) return every;
	return inRange
		.filter((product) => score(product) > 0)
		.sort((a, b) => score(b) - score(a));
}

export function sorted(products: Product[], sort: Sort): Product[] {
	if (sort === "cheap") return products.toSorted((a, b) => a.price - b.price);
	if (sort === "expensive")
		return products.toSorted((a, b) => b.price - a.price);
	if (sort === "discount")
		return products.toSorted((a, b) => discountOf(b) - discountOf(a));
	return products;
}

export function findProduct(id: number): Product {
	const product = PRODUCTS.find((candidate) => candidate.id === id);
	if (!product) throw new ShopError("NOT_FOUND");
	return product;
}

export function unitPrice(
	product: Product,
	choice: Choice,
	base = product.price,
): number {
	return product.variants.reduce(
		(sum, variant) =>
			sum +
			(variant.values.find((v) => v.value === choice[variant.name])?.extra ??
				0),
		base,
	);
}

/** The product's own spelling of a choice, case aside; every attribute has to be named. */
function matchChoice(product: Product, given: Choice): Choice {
	const same = (a: string, b: string) =>
		a.trim().toLowerCase() === b.trim().toLowerCase();
	const options = Object.fromEntries(
		product.variants.map((v) => [v.name, v.values.map((x) => x.value)]),
	);
	return Object.fromEntries(
		product.variants.map((variant) => {
			const key = Object.keys(given).find((name) => same(name, variant.name));
			const value = variant.values.find(
				(v) => key && same(v.value, String(given[key])),
			);
			if (!value) throw new ShopError("VARIATION_REQUIRED", options);
			if (value.soldOut) throw new ShopError("OUT_OF_STOCK");
			return [variant.name, value.value];
		}),
	);
}

export class ShopState {
	filters = { ...NO_FILTERS } as Filters;
	sort: Sort = "popular";
	view: ShopView = "catalog";
	cart = [] as CartLine[];
	favorites = [] as number[];
	coupon = "";
	/** Which celebration of an applied promo code is on screen; 0 when none. */
	cheering = 0;
	private cheers = 0;
	/** The product whose side panel is open. */
	opened?: number;
	/** The product the last action touched, so the list can point at it. */
	touched?: number;

	get count() {
		return this.cart.reduce((sum, line) => sum + line.quantity, 0);
	}
	get subtotal() {
		return this.cart.reduce(
			(sum, line) =>
				sum + unitPrice(line.product, line.variation) * line.quantity,
			0,
		);
	}
	get total() {
		return (
			this.subtotal -
			Math.round(this.subtotal * (COUPONS[this.coupon] ?? 0)) / 100
		);
	}

	quantityOf(id: number) {
		return this.cart.reduce(
			(sum, line) => sum + (line.product.id === id ? line.quantity : 0),
			0,
		);
	}

	/** Everything the filter panel sets; the typed search stays. */
	resetFilters() {
		this.show({ query: this.filters.query });
		this.sort = "popular";
	}

	/** What is still in stock and not yet in the cart; the variations of a product share its stock. */
	leftOf(id: number) {
		return findProduct(id).stock - this.quantityOf(id);
	}

	show(filters: Partial<Filters>) {
		this.filters = { ...NO_FILTERS, ...filters };
		this.view = "catalog";
		this.touched = undefined;
	}

	add(id: number, quantity = 1, given: Choice = {}) {
		const product = findProduct(id);
		if (!product.stock) throw new ShopError("OUT_OF_STOCK");
		const variation = matchChoice(product, given);
		const key = [id, ...Object.values(variation)].join(":");
		const before = this.cart.find((line) => line.key === key)?.quantity ?? 0;
		if (!Number.isInteger(quantity) || quantity < 1)
			throw new ShopError("INVALID_QUANTITY");
		if (quantity > this.leftOf(id)) throw new ShopError("LIMIT_EXCEEDED");
		const line: CartLine = {
			key,
			product,
			variation,
			quantity: before + quantity,
		};
		this.cart = before
			? this.cart.map((x) => (x.key === key ? line : x))
			: [...this.cart, line];
		this.touched = id;
	}

	setQuantity(key: string, quantity: number) {
		const line = this.cart.find((x) => x.key === key);
		if (!line) throw new ShopError("CART_ITEM_GONE");
		if (!Number.isInteger(quantity) || quantity < 0)
			throw new ShopError("INVALID_QUANTITY");
		if (quantity - line.quantity > this.leftOf(line.product.id))
			throw new ShopError("LIMIT_EXCEEDED");
		this.cart = quantity
			? this.cart.map((x) => (x.key === key ? { ...x, quantity } : x))
			: this.cart.filter((x) => x.key !== key);
	}

	/** Takes every variation of a product out of the cart. */
	removeProduct(id: number) {
		this.cart = this.cart.filter((line) => line.product.id !== id);
	}

	removeCoupon(code: string) {
		if (!this.coupon || code.trim().toUpperCase() !== this.coupon)
			throw new ShopError("NOT_FOUND");
		this.coupon = "";
	}

	clearCart() {
		this.cart = [];
		this.coupon = "";
	}

	applyCoupon(code: string) {
		const known = code.trim().toUpperCase();
		if (!(known in COUPONS)) throw new ShopError("NOT_FOUND");
		this.coupon = known;
		this.cheering = ++this.cheers;
	}

	clearFavorites() {
		this.favorites = [];
	}

	setFavorite(id: number, on: boolean) {
		findProduct(id);
		const rest = this.favorites.filter((x) => x !== id);
		this.favorites = on ? [...rest, id] : rest;
		this.touched = id;
	}

	reset() {
		this.show({});
		this.sort = "popular";
		this.clearCart();
		this.favorites = [];
		this.opened = undefined;
		this.cheering = 0;
	}
}
