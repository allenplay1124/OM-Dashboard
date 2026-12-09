import { BackgroundEffect } from '../settings';
import { clamp, ThemePalette } from './drift';
import { drawSakuraPetal } from './sakura';

export interface CardTopperController {
	setPalette(palette: ThemePalette): void;
	destroy(): void;
}

interface TopperEntry {
	card: HTMLElement;
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;
	seed: number;
	width: number;
}

const TOPPER_HEIGHT = 18;
const BORDER_Y = 11.5;

/** Deterministic pseudo-random generator in [0, 1) so each card keeps a unique natural shape. */
function seededRandom(seed: number): () => number {
	let state = seed * 2654435761;
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 4294967296;
	};
}

function drawSnowCap(
	ctx: CanvasRenderingContext2D,
	width: number,
	seed: number,
	palette: ThemePalette,
): void {
	const rand = seededRandom(seed);
	const steps = clamp(Math.round(width / 10), 18, 84);
	const phaseA = rand() * Math.PI * 2;
	const phaseB = rand() * Math.PI * 2;
	const phaseC = rand() * Math.PI * 2;

	const topPoints: Array<[number, number]> = [];
	const bottomPoints: Array<[number, number]> = [];

	for (let i = 0; i <= steps; i++) {
		const u = i / steps;
		const x = 3 + u * Math.max(1, width - 6);
		// Taper smoothly near both 5px rounded corners of the card.
		const edgeTaper = Math.sin(Math.min(1, u * 7) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - u) * 7) * (Math.PI / 2));
		const mound =
			5.2 +
			Math.sin(u * Math.PI * 2.5 + phaseA) * 2.1 +
			Math.cos(u * Math.PI * 5.7 + phaseB) * 1.1;
		const topY = BORDER_Y - mound * edgeTaper;

		const drapeWave = Math.max(0, Math.sin(u * Math.PI * 4.2 + phaseC));
		const bottomOffset = (0.8 + Math.pow(drapeWave, 3) * 3.1) * edgeTaper;
		const bottomY = BORDER_Y + bottomOffset;

		topPoints.push([x, topY]);
		bottomPoints.push([x, bottomY]);
	}

	const traceSmoothTop = () => {
		const first = topPoints[0];
		if (!first) return;
		ctx.moveTo(first[0], BORDER_Y);
		ctx.lineTo(first[0], first[1]);
		for (let i = 0; i < topPoints.length - 1; i++) {
			const p0 = topPoints[i]!;
			const p1 = topPoints[i + 1]!;
			ctx.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
		}
		const last = topPoints[topPoints.length - 1]!;
		ctx.lineTo(last[0], last[1]);
	};

	const traceSmoothBottom = () => {
		const lastBottom = bottomPoints[bottomPoints.length - 1]!;
		ctx.lineTo(lastBottom[0], lastBottom[1]);
		for (let i = bottomPoints.length - 1; i > 0; i--) {
			const p0 = bottomPoints[i]!;
			const p1 = bottomPoints[i - 1]!;
			ctx.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
		}
		const firstBottom = bottomPoints[0]!;
		ctx.lineTo(firstBottom[0], firstBottom[1]);
	};

	ctx.save();
	ctx.shadowColor = palette.isDark ? 'rgba(0, 0, 0, 0.38)' : 'rgba(105, 140, 180, 0.28)';
	ctx.shadowBlur = 3;
	ctx.shadowOffsetY = 1.5;

	ctx.beginPath();
	traceSmoothTop();
	traceSmoothBottom();
	ctx.closePath();

	const grad = ctx.createLinearGradient(0, 2, 0, BORDER_Y + 4);
	grad.addColorStop(0, palette.snowTop);
	grad.addColorStop(1, palette.snowBottom);
	ctx.fillStyle = grad;
	ctx.fill();
	ctx.restore();

	ctx.beginPath();
	traceSmoothTop();
	ctx.strokeStyle = palette.snowRim;
	ctx.lineWidth = 0.9;
	ctx.stroke();
}

function drawSakuraCap(
	ctx: CanvasRenderingContext2D,
	width: number,
	seed: number,
	palette: ThemePalette,
): void {
	const rand = seededRandom(seed);
	const steps = clamp(Math.round(width / 12), 14, 72);
	const phase = rand() * Math.PI * 2;

	ctx.save();
	ctx.shadowColor = palette.isDark ? 'rgba(0, 0, 0, 0.35)' : 'rgba(175, 85, 120, 0.22)';
	ctx.shadowBlur = 3;
	ctx.shadowOffsetY = 1.2;

	ctx.beginPath();
	ctx.moveTo(4, BORDER_Y + 1);
	for (let i = 0; i <= steps; i++) {
		const u = i / steps;
		const x = 4 + u * Math.max(1, width - 8);
		const taper = Math.sin(Math.min(1, u * 6) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - u) * 6) * (Math.PI / 2));
		const h = (3.4 + Math.sin(u * Math.PI * 3.1 + phase) * 1.4) * taper;
		ctx.lineTo(x, BORDER_Y - h);
	}
	ctx.lineTo(width - 4, BORDER_Y + 1);
	ctx.closePath();

	const grad = ctx.createLinearGradient(0, BORDER_Y - 6, 0, BORDER_Y + 2);
	grad.addColorStop(0, palette.sakuraBaseTop);
	grad.addColorStop(1, palette.sakuraBaseBottom);
	ctx.fillStyle = grad;
	ctx.fill();
	ctx.restore();

	const petalCount = clamp(Math.round(width / 8.5), 24, 96);
	for (let i = 0; i < petalCount; i++) {
		const u = 0.02 + rand() * 0.96;
		const x = u * width;
		const taper = Math.sin(Math.min(1, u * 6) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - u) * 6) * (Math.PI / 2));
		const y = BORDER_Y - rand() * 5.2 * taper + (rand() < 0.25 ? rand() * 2.4 : 0);
		const size = 3.4 + rand() * 2.5;
		const color = palette.sakuraColors[i % palette.sakuraColors.length] ?? '#f9b4cb';
		drawSakuraPetal(
			ctx,
			x,
			y,
			size,
			rand() * Math.PI * 2,
			0.45 + rand() * 0.45,
			0.84 + rand() * 0.14,
			color,
			palette.sakuraStroke,
		);
	}
}

/**
 * Mounts snow or sakura accumulation toppers onto every `.om-card` element inside `root`.
 */
export function mountCardToppers(
	root: HTMLElement,
	effect: Exclude<BackgroundEffect, 'none'>,
	initialPalette: ThemePalette,
): CardTopperController {
	const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
	let palette = initialPalette;
	const entries: TopperEntry[] = [];

	const drawEntry = (entry: TopperEntry): void => {
		const width = Math.max(0, entry.card.offsetWidth);
		if (width <= 0) return;
		entry.width = width;
		entry.canvas.width = Math.floor(width * dpr);
		entry.canvas.height = Math.floor(TOPPER_HEIGHT * dpr);
		entry.canvas.setCssProps({ width: `${width}px`, height: `${TOPPER_HEIGHT}px` });
		entry.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		entry.ctx.clearRect(0, 0, width, TOPPER_HEIGHT);

		if (effect === 'snow') drawSnowCap(entry.ctx, width, entry.seed, palette);
		else drawSakuraCap(entry.ctx, width, entry.seed, palette);
	};

	const cards = Array.from(root.querySelectorAll<HTMLElement>('.om-card'));
	const resizeObserver = new ResizeObserver((observed) => {
		for (const item of observed) {
			const match = entries.find((entry) => entry.card === item.target);
			if (!match) continue;
			const nextWidth = Math.max(0, match.card.offsetWidth);
			if (nextWidth > 0 && nextWidth !== match.width) drawEntry(match);
		}
	});

	cards.forEach((card, index) => {
		const canvas = card.createEl('canvas', {
			cls: 'om-card-topper',
			attr: { 'aria-hidden': 'true' },
		});
		const ctx = canvas.getContext('2d');
		if (!ctx) {
			canvas.remove();
			return;
		}
		const entry: TopperEntry = { card, canvas, ctx, seed: index + 1, width: 0 };
		entries.push(entry);
		drawEntry(entry);
		resizeObserver.observe(card);
	});

	return {
		setPalette(nextPalette) {
			palette = nextPalette;
			for (const entry of entries) drawEntry(entry);
		},
		destroy() {
			resizeObserver.disconnect();
			for (const entry of entries) entry.canvas.remove();
		},
	};
}
