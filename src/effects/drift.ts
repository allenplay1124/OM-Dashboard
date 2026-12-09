export interface ThemePalette {
	isDark: boolean;
	snowBack: string;
	snowTop: string;
	snowBottom: string;
	snowRim: string;
	sakuraColors: readonly string[];
	sakuraStroke: string;
	sakuraBaseTop: string;
	sakuraBaseBottom: string;
}

export interface EffectRenderer {
	resize(width: number, height: number, dpr: number): void;
	setPalette(palette: ThemePalette, dpr: number): void;
	render(ctx: CanvasRenderingContext2D, dt: number, elapsed: number): void;
}

export const DRIFT_BINS = 72;
export const DRIFT_BASE_MIN = 12;
export const DRIFT_BASE_MAX = 22;
export const DRIFT_MAX = 46;

export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

export function getThemePalette(): ThemePalette {
	const isDark = document.body.classList.contains('theme-dark');
	if (isDark) {
		return {
			isDark: true,
			snowBack: 'rgba(176, 204, 232, 0.32)',
			snowTop: 'rgba(243, 248, 255, 0.96)',
			snowBottom: 'rgba(214, 229, 246, 0.98)',
			snowRim: 'rgba(255, 255, 255, 0.85)',
			sakuraColors: ['#ffc2d9', '#f99cc0', '#ffdbe9', '#f37ea9', '#ffe8f2'],
			sakuraStroke: 'rgba(160, 62, 102, 0.28)',
			sakuraBaseTop: 'rgba(224, 136, 170, 0.82)',
			sakuraBaseBottom: 'rgba(166, 78, 114, 0.94)',
		};
	}
	return {
		isDark: false,
		snowBack: 'rgba(202, 220, 238, 0.6)',
		snowTop: 'rgba(255, 255, 255, 0.97)',
		snowBottom: 'rgba(242, 248, 255, 0.99)',
		snowRim: 'rgba(165, 192, 220, 0.4)',
		sakuraColors: ['#f9b4cb', '#f48fb1', '#fbcfe0', '#ee789f', '#ffdce9'],
		sakuraStroke: 'rgba(196, 86, 126, 0.28)',
		sakuraBaseTop: 'rgba(247, 178, 203, 0.85)',
		sakuraBaseBottom: 'rgba(232, 134, 170, 0.95)',
	};
}

export function createDriftMap(): number[] {
	const mid = (DRIFT_BASE_MIN + DRIFT_BASE_MAX) / 2;
	const amp = (DRIFT_BASE_MAX - DRIFT_BASE_MIN) / 2;
	return Array.from({ length: DRIFT_BINS }, (_, i) => {
		const u = i / (DRIFT_BINS - 1);
		const wave =
			Math.sin(u * Math.PI * 2.4 + 0.4) * 0.55 +
			Math.cos(u * Math.PI * 5.2 + 1.1) * 0.3 +
			Math.sin(u * Math.PI * 9.5) * 0.15;
		return clamp(mid + wave * amp, DRIFT_BASE_MIN, DRIFT_BASE_MAX);
	});
}

export function sampleDrift(heights: number[], u: number): number {
	const pos = clamp(u, 0, 1) * (heights.length - 1);
	const i0 = Math.floor(pos);
	const i1 = Math.min(heights.length - 1, i0 + 1);
	const frac = pos - i0;
	const h0 = heights[i0] ?? DRIFT_BASE_MIN;
	const h1 = heights[i1] ?? DRIFT_BASE_MIN;
	return h0 + (h1 - h0) * frac;
}

export function depositDrift(heights: number[], u: number, amount: number): boolean {
	const center = Math.round(clamp(u, 0, 1) * (heights.length - 1));
	const weights: Array<[number, number]> = [
		[-1, 0.25],
		[0, 0.5],
		[1, 0.25],
	];
	let changed = false;
	for (const [offset, weight] of weights) {
		const idx = center + offset;
		if (idx < 0 || idx >= heights.length) continue;
		const prev = heights[idx] ?? DRIFT_BASE_MIN;
		const next = Math.min(DRIFT_MAX, prev + amount * weight);
		if (next > prev) {
			heights[idx] = next;
			changed = true;
		}
	}
	return changed;
}

export function traceDriftPath(
	ctx: CanvasRenderingContext2D,
	heights: number[],
	width: number,
	bottomY: number,
): void {
	ctx.beginPath();
	ctx.moveTo(0, bottomY);
	ctx.lineTo(0, bottomY - (heights[0] ?? DRIFT_BASE_MIN));

	for (let i = 0; i < heights.length - 1; i++) {
		const x0 = (i / (heights.length - 1)) * width;
		const x1 = ((i + 1) / (heights.length - 1)) * width;
		const y0 = bottomY - (heights[i] ?? DRIFT_BASE_MIN);
		const y1 = bottomY - (heights[i + 1] ?? DRIFT_BASE_MIN);
		ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
	}

	ctx.lineTo(width, bottomY - (heights[heights.length - 1] ?? DRIFT_BASE_MIN));
	ctx.lineTo(width, bottomY);
	ctx.closePath();
}
