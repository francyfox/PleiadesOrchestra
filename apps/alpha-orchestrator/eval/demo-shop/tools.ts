// Copied from the shalotts repo (src/lib/home/shop/tools.ts, 2026-12-12): the registration on
// `document.modelContext` is left out, `toolList` is exported instead.
import { CATEGORIES, type Product } from "./catalog.ts";
import { PAGES } from "./info.ts";
import {
	type Choice,
	findProduct,
	ShopError,
	type ShopState,
	type Sort,
	search,
	sorted,
	unitPrice,
} from "./shop.ts";

/**
 * The demo shop's WebMCP tools. Names, schemas and error codes follow the WordPress plugin
 * (`tools-core.js` in PleiadesOrchestra), so the agent works with this page as with a real shop.
 */

type Args = Record<string, unknown>;

const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const obj = (properties: object = {}, required: string[] = []) => ({
	type: "object",
	properties,
	required,
});

const brief = (product: Product) => ({
	id: product.id,
	name: product.name,
	category: product.category,
	price: product.price,
	regular_price: product.regular,
	currency: "USD",
	on_sale: product.price < product.regular,
	rating: product.rating,
	in_stock: product.stock > 0,
	...(product.variants.length
		? {
				variation_attributes: product.variants.map((v) => ({
					name: v.name,
					values: v.values.map((x) => x.value),
				})),
			}
		: {}),
});

const full = (product: Product) => ({
	...brief(product),
	brand: product.brand,
	sku: product.sku,
	stock: product.stock,
	reviews: product.reviews,
	attributes: product.specs,
});

const cart = (shop: ShopState) => ({
	count: shop.count,
	items: shop.cart.map((line) => ({
		key: line.key,
		id: line.product.id,
		name: line.product.name,
		quantity: line.quantity,
		price: unitPrice(line.product, line.variation),
		variation: line.variation,
	})),
	coupons: shop.coupon ? [shop.coupon] : [],
	total: shop.total,
	currency: "USD",
});

const SORTS: Record<string, Sort> = {
	price_asc: "cheap",
	price_desc: "expensive",
	discount: "discount",
};

const optional = (value: unknown) =>
	value === undefined || value === "" ? undefined : Number(value);
const idOf = (args: Args) => Number(args.id ?? args.product_id);

export function toolList(shop: ShopState) {
	const favorites = () => ({
		favorites: shop.favorites.map((id) => brief(findProduct(id))),
	});
	const tool = (
		name: string,
		description: string,
		inputSchema: object,
		run: (args: Args) => unknown,
		readOnly = false,
	) => ({
		name,
		description,
		inputSchema,
		annotations: { readOnlyHint: readOnly },
		execute: async (args: Args = {}) => {
			try {
				return { content: [{ type: "text", text: JSON.stringify(run(args)) }] };
			} catch (error) {
				const known = error instanceof ShopError ? error : undefined;
				const payload = {
					error_code: known?.code ?? "UNKNOWN",
					options: known?.options,
				};
				return {
					content: [{ type: "text", text: JSON.stringify(payload) }],
					isError: true,
				};
			}
		},
	});

	return [
		tool(
			"search_products",
			"Search the shop's catalog by keywords, with optional category, price range, sale filter and order. Shows the results to the visitor. For the cheapest or most expensive product pass `sort`, without keywords for it.",
			obj({
				query: str("Keywords"),
				category: { type: "string", enum: CATEGORIES, description: "Category" },
				min_price: num("Minimum price in USD"),
				max_price: num("Maximum price in USD"),
				on_sale: { type: "boolean", description: "Only discounted products" },
				sort: {
					type: "string",
					enum: Object.keys(SORTS),
					description:
						"Order of results: price_asc = cheapest first, price_desc = most expensive first, discount = biggest discount first",
				},
			}),
			(args) => {
				const filters = {
					query: String(args.query ?? ""),
					categories: CATEGORIES.filter(
						(category) =>
							category.toLowerCase() ===
							String(args.category ?? "").toLowerCase(),
					),
					onSale: args.on_sale === true,
					minPrice: optional(args.min_price),
					maxPrice: optional(args.max_price),
				};
				shop.show(filters);
				shop.sort = SORTS[String(args.sort)] ?? "popular";
				return sorted(search(filters), shop.sort).slice(0, 10).map(brief);
			},
			true,
		),
		tool(
			"get_product",
			"Full card of one product: attributes, variation options, stock, price, rating.",
			obj({ id: num("Product id") }, ["id"]),
			(args) => full(findProduct(idOf(args))),
			true,
		),
		tool(
			"list_categories",
			"All product categories of the shop.",
			obj(),
			() => CATEGORIES,
			true,
		),
		tool(
			"get_cart",
			"The visitor's current cart: items with their keys, quantities, total.",
			obj(),
			() => cart(shop),
			true,
		),
		tool(
			"add_to_cart",
			"Add a product to the visitor's cart. For a product with variations pass `variation`: each variation attribute name with one of its allowed values.",
			obj(
				{
					id: num("Product id"),
					quantity: num("How many, default 1"),
					variation: {
						type: "object",
						description:
							'Attribute name to chosen value, e.g. {"Color": "Black"}',
						additionalProperties: { type: "string" },
					},
				},
				["id"],
			),
			(args) => {
				shop.add(
					idOf(args),
					Number(args.quantity ?? 1),
					(args.variation ?? {}) as Choice,
				);
				return cart(shop);
			},
		),
		tool(
			"update_cart_item",
			"Change the quantity of a cart item (use the key from get_cart).",
			obj({ key: str("Cart item key"), quantity: num("New quantity") }, [
				"key",
				"quantity",
			]),
			(args) => {
				shop.setQuantity(String(args.key), Number(args.quantity));
				return cart(shop);
			},
		),
		tool(
			"remove_cart_item",
			"Remove an item from the cart (use the key from get_cart).",
			obj({ key: str("Cart item key") }, ["key"]),
			(args) => {
				shop.setQuantity(String(args.key), 0);
				return cart(shop);
			},
		),
		tool(
			"clear_cart",
			"Remove every item from the visitor's cart in one step.",
			obj(),
			() => {
				shop.clearCart();
				return { cleared: true };
			},
		),
		tool(
			"apply_coupon",
			"Apply a discount code the visitor gave to their cart.",
			obj({ code: str("The coupon code, as the visitor wrote it") }, ["code"]),
			(args) => {
				shop.applyCoupon(String(args.code ?? ""));
				return cart(shop);
			},
		),
		tool(
			"remove_coupon",
			"Take an applied discount code off the cart (the codes are listed by get_cart).",
			obj({ code: str("The applied coupon code") }, ["code"]),
			(args) => {
				shop.removeCoupon(String(args.code ?? ""));
				return cart(shop);
			},
		),
		tool(
			"get_current_product",
			"The product the visitor has open right now. Empty when none is open.",
			obj(),
			() => (shop.opened === undefined ? {} : full(findProduct(shop.opened))),
			true,
		),
		tool(
			"search_site",
			"Search the shop's information pages by keywords (delivery, returns, payment, warranty, contacts).",
			obj({ query: str("Keywords") }, ["query"]),
			(args) => {
				const wanted = String(args.query ?? "")
					.toLowerCase()
					.split(/[^a-z]+/)
					.filter((word) => word.length > 2);
				const found = PAGES.filter((page) =>
					wanted.some((word) =>
						`${page.title} ${page.keywords}`.toLowerCase().includes(word),
					),
				);
				return (found.length ? found : PAGES).map(({ title, text }) => ({
					title,
					text,
				}));
			},
			true,
		),
		tool(
			"checkout",
			"Take the visitor's cart to checkout. This is a demo shop: it shows the cart and places no order.",
			obj(),
			() => {
				if (!shop.cart.length)
					return { ordered: false, note: "The cart is empty." };
				shop.view = "cart";
				return {
					ordered: false,
					note: "This is a demo shop: no order is placed and nothing is paid.",
					...cart(shop),
				};
			},
		),
		tool(
			"list_favorites",
			"The products in the visitor's favorites (wishlist).",
			obj(),
			favorites,
			true,
		),
		tool(
			"add_to_favorites",
			"Save a product to the visitor's favorites (wishlist).",
			obj({ id: num("Product id") }, ["id"]),
			(args) => {
				shop.setFavorite(idOf(args), true);
				return favorites();
			},
		),
		tool(
			"remove_from_favorites",
			"Remove a product from the visitor's favorites (wishlist).",
			obj({ id: num("Product id") }, ["id"]),
			(args) => {
				shop.setFavorite(idOf(args), false);
				return favorites();
			},
		),
	];
}
