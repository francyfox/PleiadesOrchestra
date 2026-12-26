// Draws the theme's art into src/assets: `bun run art` in packages/ui. Deterministic (seeded).
// Snowflakes are a pencil flip-book that moves like the shalotts.site hero logo.

type Point = [number, number];

let seed = 1;
const rand = (min = 0, max = 1) => {
	seed = (seed * 16807) % 2147483647;
	return min + (seed / 2147483647) * (max - min);
};
const f = (n: number) => n.toFixed(1);
const at = ([x, y]: Point, angle: number, r: number): Point => [
	x + Math.cos(angle) * r,
	y + Math.sin(angle) * r,
];
const quad = (a: Point, c: Point, b: Point, t: number): Point => [
	(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t ** 2 * b[0],
	(1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t ** 2 * b[1],
];
const svg = (title: string, box: string, ratio: string, body: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="${ratio}"><title>${title}</title>${body}</svg>\n`;

// A leaf: two curves, a midrib and side veins.
function leaf(base: Point, angle: number, size: number, fill: string) {
	const tip = at(base, angle, size);
	const mid = at(base, angle, size * 0.45);
	const left = at(mid, angle - Math.PI / 2, size * 0.42);
	const right = at(mid, angle + Math.PI / 2, size * 0.42);
	let veins = `M${base.map(f)}L${tip.map(f)}`;
	for (const t of [0.3, 0.5, 0.7]) {
		const from = at(base, angle, size * t);
		for (const side of [-0.8, 0.8])
			veins += `M${from.map(f)}L${at(from, angle + side, size * 0.2 * (1.1 - t)).map(f)}`;
	}
	return `<path fill="${fill}" d="M${base.map(f)}Q${left.map(f)} ${tip.map(f)}Q${right.map(f)} ${base.map(f)}Z"/><path fill="none" stroke="#e6e8ff" stroke-width=".7" opacity=".55" d="${veins}"/>`;
}

// ── Branches ────────────────────────────────────────────────────────────────
function branch(
	from: Point,
	angle: number,
	length: number,
	width: number,
	depth: number,
): string {
	const to = at(from, angle + rand(-0.25, 0.25), length);
	const bend = at(
		at(from, angle, length / 2),
		angle + Math.PI / 2,
		length * rand(-0.22, 0.22),
	);
	const sides: Point[][] = [[], []];
	let bark = "";
	for (let i = 0; i <= 8; i++) {
		const t = i / 8;
		const p = quad(from, bend, to, t);
		const half = (width * (1 - t * 0.6)) / 2;
		sides[0]?.push(at(p, angle - Math.PI / 2, half * rand(0.85, 1.15)));
		sides[1]?.push(at(p, angle + Math.PI / 2, half * rand(0.85, 1.15)));
		if (width > 6 && i < 7)
			bark += `M${at(p, angle + Math.PI / 2, rand(-half, half) * 0.7).map(f)}l${f(Math.cos(angle) * length * 0.07)} ${f(Math.sin(angle) * length * 0.07)}`;
	}
	let out = `<path fill="#3f4391" d="M${[...(sides[0] ?? []), ...(sides[1] ?? []).reverse()].map((p) => p.map(f)).join("L")}Z"/>`;
	if (bark)
		out += `<path fill="none" stroke="#aeb4f0" stroke-width="1" stroke-linecap="round" d="${bark}"/>`;
	if (depth === 0) {
		for (let i = 0; i < 3; i++)
			out += leaf(
				to,
				angle + (i - 1) * 0.8 + rand(-0.2, 0.2),
				rand(13, 24),
				rand() > 0.7 ? "#c9a352" : "#6d74c9",
			);
		return out;
	}
	for (const [t, side] of [
		[0.35, -1],
		[0.62, 1],
		[0.98, -0.35],
		[0.98, 0.5],
	] as const) {
		out += branch(
			quad(from, bend, to, t),
			angle + side * rand(0.5, 0.9),
			length * rand(0.5, 0.68),
			width * (1 - t * 0.6) * 0.75,
			depth - 1,
		);
		if (rand() > 0.6)
			out += leaf(
				quad(from, bend, to, t),
				angle - side * 1.2,
				rand(11, 18),
				"#6d74c9",
			);
	}
	return out;
}

// ── Night city ──────────────────────────────────────────────────────────────
function building(x: number, w: number, h: number, ground: number) {
	const top = ground - h;
	const cx = x + w / 2;
	const roof = Math.floor(rand(0, 5));
	let d = `M${x} ${ground}V${f(top)}`;
	if (roof === 0) {
		// Gothic spire with a finial and two pinnacles.
		const tip = top - w * rand(1.4, 2.4);
		d += `V${f(top - 12)}L${x + 3} ${f(top)}L${f(cx)} ${f(tip)}L${x + w - 3} ${f(top)}L${x + w} ${f(top - 12)}V${f(top)}`;
		d += `M${f(cx - 1)} ${f(tip + 2)}v-10l1-7l1 7v10z`;
		d += `M${x + w} ${f(top)}`;
	} else if (roof === 1) {
		d += `C${x} ${f(top - w * 0.55)} ${f(cx - 3)} ${f(top - w * 0.5)} ${f(cx)} ${f(top - w * 0.85)}C${f(cx + 3)} ${f(top - w * 0.5)} ${x + w} ${f(top - w * 0.55)} ${x + w} ${f(top)}`;
	} else if (roof === 2) {
		d += `L${f(cx)} ${f(top - w * 0.45)}L${x + w} ${f(top)}`;
	} else if (roof === 3) {
		for (let i = 0; i < 4; i++) d += `h${f(w / 8)}v-7h${f(w / 8)}v7`;
	} else {
		d += `h${f(w * 0.2)}v-14h7v14H${x + w}`;
	}
	return `${d}V${ground}Z`;
}

function windows(x: number, w: number, h: number, ground: number) {
	let d = "";
	for (let wy = ground - h + 14; wy < ground - 16; wy += 17)
		for (let wx = x + 7; wx < x + w - 9; wx += 12)
			if (rand() > 0.72) d += `M${f(wx)} ${f(wy + 3)}q2.5-5 5 0v6h-5z`;
	return d;
}

function city() {
	const ground = 360;
	const layers = [
		{ fill: "#8f95dc", opacity: 0.3, h: [110, 200], w: [30, 60], lit: 0 },
		{ fill: "#565cb0", opacity: 0.55, h: [60, 140], w: [34, 66], lit: 0.45 },
		{ fill: "#2f337a", opacity: 0.9, h: [30, 80], w: [44, 90], lit: 0.9 },
	] as const;
	let body = "";
	for (const layer of layers) {
		let d = "";
		let lit = "";
		for (let x = 0; x < 1600; ) {
			const w = Math.round(rand(...layer.w));
			const h = Math.round(rand(...layer.h));
			d += building(x, w, h, ground);
			if (layer.lit) lit += windows(x, w, h, ground);
			x += w - 2;
		}
		body += `<path fill="${layer.fill}" opacity="${layer.opacity}" d="${d}"/>`;
		if (lit) body += `<path fill="#f0cd78" opacity="${layer.lit}" d="${lit}"/>`;
	}
	return svg("Night city", "0 0 1600 360", "xMidYMax slice", body);
}

// ── Snow ────────────────────────────────────────────────────────────────────
// The shalotts logo's own recipe (its components/logo-sketch.ts and pencil.ts):
// 12 frames of 180 ms, every line drawn twice with a fresh wobble, diamonds that
// breathe away from the centre, one hatched diamond going round, a pulsing core.
const FRAMES = 12;
const FRAME_MS = 180;

// Paths use only absolute M, L and C, so every number is a coordinate to nudge.
const wobble = (d: string) =>
	d.replace(/-?\d+(\.\d+)?/g, (v) => f(Number(v) + rand(-1.3, 1.3)));

const oval = ([x, y]: Point, r: number) => {
	const c = r * 0.55;
	return `M${x - r} ${y}C${x - r} ${y - c} ${x - c} ${y - r} ${x} ${y - r}C${x + c} ${y - r} ${x + r} ${y - c} ${x + r} ${y}C${x + r} ${y + c} ${x + c} ${y + r} ${x} ${y + r}C${x - c} ${y + r} ${x - r} ${y + c} ${x - r + 1} ${y - 3}`;
};

type Flake = { x: number; y: number; r: number; tilt: number };

function flakeFrame({ x, y, r, tilt }: Flake, frame: number) {
	const phase = (frame / FRAMES) * Math.PI * 2;
	const centre: Point = [x, y];
	const part = { line: "", accent: "", hatch: "", lit: "" };
	const path = (...points: Point[]) =>
		`M${points.map((p) => p.map(f).join(" ")).join("L")}`;
	for (let k = 0; k < 6; k++) {
		const a = tilt + (k * Math.PI) / 3;
		const out = r * (0.05 + 0.08 * Math.sin(phase - (k * Math.PI) / 3));
		const root = at(centre, a, r * 0.16);
		const near = at(centre, a, r * 0.6 + out);
		part.line += path(root, near);
		const fork = at(centre, a, r * 0.38);
		for (const side of [-1, 1])
			part.line += path(fork, at(fork, a + side * 0.9, r * 0.22));
		const middle = at(near, a, r * 0.24);
		const far = at(near, a, r * 0.48);
		const left = at(middle, a - Math.PI / 2, r * 0.16);
		const right = at(middle, a + Math.PI / 2, r * 0.16);
		part.accent += path(near, left, far, right, near);
		let lines = "";
		for (const t of [0.25, 0.5, 0.75])
			lines += path(quad(near, left, left, t), quad(right, right, far, t));
		if (Math.floor((frame * 6) / FRAMES) === k) part.lit += lines;
		else part.hatch += lines;
	}
	part.line += oval(centre, r * 0.16);
	part.accent += oval(centre, r * (0.06 + 0.025 * Math.sin(phase)));
	return part;
}

function snow() {
	seed = 41;
	// Kept to the edges: text sits in the middle.
	const flakes: Flake[] = [
		{ x: 1040, y: 215, r: 70, tilt: 0.3 },
		{ x: 1390, y: 330, r: 90, tilt: 0.8 },
		{ x: 1330, y: 760, r: 66, tilt: 0.1 },
		{ x: 520, y: 800, r: 80, tilt: 0.5 },
		{ x: 930, y: 790, r: 46, tilt: 0.9 },
		{ x: 780, y: 45, r: 34, tilt: 0.2 },
		{ x: 130, y: 300, r: 58, tilt: 0.6 },
	];
	return flipbook(
		"Pencil snowflakes",
		"0 0 1600 900",
		"xMidYMid slice",
		flakes,
	);
}

function flipbook(title: string, box: string, ratio: string, flakes: Flake[]) {
	let frames = "";
	for (let frame = 0; frame < FRAMES; frame++) {
		const parts = flakes.map((flake) => flakeFrame(flake, frame));
		const all = (key: "line" | "accent" | "hatch" | "lit") =>
			wobble(parts.map((p) => p[key]).join(""));
		let passes = "";
		for (const [width, opacity] of [
			[2, 0.85],
			[1.1, 0.45],
		])
			passes += `<g stroke-width="${width}" opacity="${opacity}"><path d="${all("line")}"/><g stroke="#e0456a"><path d="${all("accent")}"/><path opacity=".4" d="${all("hatch")}"/><path stroke-width="${(width as number) * 1.4}" d="${all("lit")}"/></g></g>`;
		frames += `<g class="f" style="animation-delay:${(frame - FRAMES) * FRAME_MS}ms">${passes}</g>`;
	}
	const style = `<style>
.f{opacity:0;animation:flip ${FRAMES * FRAME_MS}ms step-end infinite}
@keyframes flip{0%{opacity:1}${(100 / FRAMES).toFixed(3)}%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.f{animation:none}.f:first-of-type{opacity:1}}
</style>`;
	return svg(
		title,
		box,
		ratio,
		`${style}<g fill="none" stroke="#6a78d6" stroke-linecap="round" stroke-linejoin="round">${frames}</g>`,
	);
}

// ── Icon ────────────────────────────────────────────────────────────────────
// The same snowflake, solid and heavy enough to read at 16 px.
function icon(corner: number, scale: number) {
	let arms = "";
	let diamonds = "";
	for (let k = 0; k < 6; k++) {
		const a = -Math.PI / 2 + (k * Math.PI) / 3;
		const c: Point = [32, 32];
		arms += `M32 32L${at(c, a, 18).map(f)}`;
		const mid = at(c, a, 21);
		diamonds += `M${[at(c, a, 13), at(mid, a - Math.PI / 2, 5.5), at(c, a, 30), at(mid, a + Math.PI / 2, 5.5)].map((p) => p.map(f).join(" ")).join("L")}Z`;
	}
	return svg(
		"Pleiades",
		"0 0 64 64",
		"xMidYMid meet",
		`<rect width="64" height="64" rx="${corner}" fill="#1a1c4a"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)"><path stroke="#aab6ff" stroke-width="4" stroke-linecap="round" d="${arms}"/><path fill="#ff5c7a" d="${diamonds}"/><circle cx="32" cy="32" r="6" fill="#e0bd6a"/></g>`,
	);
}

seed = 7;
const branches = svg(
	"Branches",
	"0 0 640 520",
	"xMaxYMin meet",
	branch([660, 30], 2.95, 230, 26, 3) + branch([650, -10], 2.3, 150, 14, 2),
);
seed = 3;
const art = { branches, city: city(), snow: snow() };

for (const [name, out] of Object.entries(art)) {
	if (/NaN|undefined|Infinity/.test(out))
		throw new Error(`${name}: bad number`);
	await Bun.write(new URL(`../src/assets/${name}.svg`, import.meta.url), out);
	console.log(name, `${(out.length / 1024).toFixed(0)} KB`);
}

// Favicons and app icons of both sites; PNGs need `rsvg-convert` (librsvg).
const apps = new URL("../../../apps/", import.meta.url).pathname;
seed = 5;
await Bun.write(
	`${apps}admin/static/boot.svg`,
	flipbook("Loading", "0 0 200 200", "xMidYMid meet", [
		{ x: 100, y: 100, r: 82, tilt: -Math.PI / 2 },
	]),
);
for (const app of ["admin", "docs"])
	await Bun.write(`${apps}${app}/static/favicon.svg`, icon(14, 1));
for (const [name, size, scale] of [
	["apple-touch-icon", 180, 0.9],
	["icon-192", 192, 0.9],
	["icon-512", 512, 0.9],
	["icon-maskable-512", 512, 0.72],
] as const) {
	const source = Buffer.from(icon(0, scale));
	await Bun.$`rsvg-convert -w ${size} -h ${size} -o ${apps}docs/static/${name}.png < ${source}`;
}
