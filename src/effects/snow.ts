import {
	clamp,
	createDriftMap,
	depositDrift,
	DRIFT_BASE_MAX,
	DRIFT_BASE_MIN,
	DRIFT_MAX,
	EffectRenderer,
	sampleDrift,
	ThemePalette,
	traceDriftPath,
} from './drift';

interface Snowflake {
	x: number;
	y: number;
	radius: number;
	vy: number;
	vx: number;
	swayAmp: number;
	swayFreq: number;
	phase: number;
	rot: number;
	rotSpeed: number;
	opacity: number;
	crystalline: boolean;
}

interface Sparkle {
	u: number;
	offset: number;
	radius: number;
	alpha: number;
}

const BANK_CANVAS_HEIGHT = 68;
const SPRITE_SIZE = 32;
const BANK_REDRAW_INTERVAL_S = 0.5;

function createOrbSprite(): HTMLCanvasElement {
	const sprite = createEl('canvas');
	sprite.width = SPRITE_SIZE;
	sprite.height = SPRITE_SIZE;
	const sctx = sprite.getContext('2d');
	if (sctx) {
		const half = SPRITE_SIZE / 2;
		const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
		grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
		grad.addColorStop(0.55, 'rgba(246, 250, 255, 0.75)');
		grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
		sctx.fillStyle = grad;
		sctx.beginPath();
		sctx.arc(half, half, half, 0, Math.PI * 2);
		sctx.fill();
	}
	return sprite;
}

function createCrystalSprite(): HTMLCanvasElement {
	const sprite = createEl('canvas');
	sprite.width = SPRITE_SIZE;
	sprite.height = SPRITE_SIZE;
	const sctx = sprite.getContext('2d');
	if (sctx) {
		const half = SPRITE_SIZE / 2;
		const r = half * 0.82;
		sctx.translate(half, half);
		sctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
		sctx.lineWidth = 1.8;
		sctx.lineCap = 'round';
		for (let i = 0; i < 6; i++) {
			sctx.rotate(Math.PI / 3);
			sctx.beginPath();
			sctx.moveTo(0, 0);
			sctx.lineTo(0, -r);
			sctx.moveTo(0, -r * 0.55);
			sctx.lineTo(-r * 0.24, -r * 0.78);
			sctx.moveTo(0, -r * 0.55);
			sctx.lineTo(r * 0.24, -r * 0.78);
			sctx.stroke();
		}
	}
	return sprite;
}

function resetSnowflake(flake: Snowflake, width: number, height: number, fromTop: boolean): void {
	const radius = 1.6 + Math.random() * 3.1;
	flake.x = Math.random() * width;
	flake.y = fromTop ? -12 - Math.random() * 30 : Math.random() * Math.max(1, height - DRIFT_BASE_MAX);
	flake.radius = radius;
	flake.vy = 22 + Math.random() * 34 + radius * 2.2;
	flake.vx = (Math.random() - 0.5) * 14;
	flake.swayAmp = 8 + Math.random() * 18;
	flake.swayFreq = 0.7 + Math.random() * 1.1;
	flake.phase = Math.random() * Math.PI * 2;
	flake.rot = Math.random() * Math.PI * 2;
	flake.rotSpeed = (Math.random() - 0.5) * 0.9;
	flake.opacity = 0.48 + Math.random() * 0.45;
	flake.crystalline = radius > 3.3 && Math.random() < 0.45;
}

function createSnowflake(width: number, height: number, fromTop: boolean): Snowflake {
	const flake: Snowflake = {
		x: 0,
		y: 0,
		radius: 2,
		vy: 30,
		vx: 0,
		swayAmp: 12,
		swayFreq: 1,
		phase: 0,
		rot: 0,
		rotSpeed: 0,
		opacity: 0.7,
		crystalline: false,
	};
	resetSnowflake(flake, width, height, fromTop);
	return flake;
}

function renderSnowBankToCache(
	bankCtx: CanvasRenderingContext2D,
	heights: number[],
	backHeights: number[],
	sparkles: Sparkle[],
	width: number,
	dpr: number,
	palette: ThemePalette,
): void {
	bankCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
	bankCtx.clearRect(0, 0, width, BANK_CANVAS_HEIGHT);

	for (let i = 0; i < heights.length; i++) {
		backHeights[i] = (heights[i] ?? DRIFT_BASE_MIN) + 4 + Math.sin(i * 0.45) * 2.5;
	}
	traceDriftPath(bankCtx, backHeights, width, BANK_CANVAS_HEIGHT);
	bankCtx.fillStyle = palette.snowBack;
	bankCtx.fill();

	traceDriftPath(bankCtx, heights, width, BANK_CANVAS_HEIGHT);
	const grad = bankCtx.createLinearGradient(0, BANK_CANVAS_HEIGHT - DRIFT_MAX, 0, BANK_CANVAS_HEIGHT);
	grad.addColorStop(0, palette.snowTop);
	grad.addColorStop(1, palette.snowBottom);
	bankCtx.fillStyle = grad;
	bankCtx.fill();

	bankCtx.beginPath();
	bankCtx.moveTo(0, BANK_CANVAS_HEIGHT - (heights[0] ?? DRIFT_BASE_MIN));
	for (let i = 0; i < heights.length - 1; i++) {
		const x0 = (i / (heights.length - 1)) * width;
		const x1 = ((i + 1) / (heights.length - 1)) * width;
		const y0 = BANK_CANVAS_HEIGHT - (heights[i] ?? DRIFT_BASE_MIN);
		const y1 = BANK_CANVAS_HEIGHT - (heights[i + 1] ?? DRIFT_BASE_MIN);
		bankCtx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
	}
	bankCtx.lineTo(width, BANK_CANVAS_HEIGHT - (heights[heights.length - 1] ?? DRIFT_BASE_MIN));
	bankCtx.strokeStyle = palette.snowRim;
	bankCtx.lineWidth = 1.25;
	bankCtx.stroke();

	for (const s of sparkles) {
		const x = s.u * width;
		const y = BANK_CANVAS_HEIGHT - sampleDrift(heights, s.u) + s.offset;
		bankCtx.fillStyle = `rgba(255, 255, 255, ${s.alpha})`;
		bankCtx.beginPath();
		bankCtx.arc(x, y, s.radius, 0, Math.PI * 2);
		bankCtx.fill();
	}
}

/** Creates the falling snowflake simulation with sprite-cached rendering and cached bottom snow bank. */
export function createSnowRenderer(initialPalette: ThemePalette): EffectRenderer {
	const heights = createDriftMap();
	const backHeights = new Array<number>(heights.length).fill(DRIFT_BASE_MIN);
	const sparkles: Sparkle[] = Array.from({ length: 16 }, () => ({
		u: Math.random(),
		offset: 2 + Math.random() * 7,
		radius: 0.9 + Math.random() * 1.1,
		alpha: 0.45 + Math.random() * 0.45,
	}));

	const orbSprite = createOrbSprite();
	const crystalSprite = createCrystalSprite();
	const bankCanvas = createEl('canvas');
	const bankCtx = bankCanvas.getContext('2d');

	let palette = initialPalette;
	let width = 0;
	let height = 0;
	let cachedDpr = 1;
	let snowflakes: Snowflake[] = [];
	let bankDirty = true;
	let bankRedrawTimer = 0;

	const rebuildBank = (dpr: number): void => {
		if (!bankCtx || width <= 0) return;
		cachedDpr = dpr;
		bankCanvas.width = Math.floor(width * dpr);
		bankCanvas.height = Math.floor(BANK_CANVAS_HEIGHT * dpr);
		renderSnowBankToCache(bankCtx, heights, backHeights, sparkles, width, dpr, palette);
		bankDirty = false;
		bankRedrawTimer = 0;
	};

	return {
		resize(nextWidth, nextHeight, dpr) {
			width = nextWidth;
			height = nextHeight;
			const count = clamp(Math.round((width * height) / 14000), 24, 64);
			snowflakes = Array.from({ length: count }, () => createSnowflake(width, height, false));
			rebuildBank(dpr);
		},
		setPalette(nextPalette, dpr) {
			palette = nextPalette;
			rebuildBank(dpr);
		},
		render(ctx, dt, elapsed) {
			ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0);
			for (let i = 0; i < snowflakes.length; i++) {
				const flake = snowflakes[i];
				if (!flake) continue;
				if (dt > 0) {
					flake.y += flake.vy * dt;
					flake.x += (flake.vx + Math.sin(elapsed * flake.swayFreq + flake.phase) * flake.swayAmp) * dt;
					flake.rot += flake.rotSpeed * dt;
					if (flake.x < -16) flake.x = width + 16;
					if (flake.x > width + 16) flake.x = -16;

					const u = clamp(flake.x / width, 0, 1);
					if (flake.y >= height - sampleDrift(heights, u) + 2) {
						if (depositDrift(heights, u, 0.45)) bankDirty = true;
						resetSnowflake(flake, width, height, true);
						continue;
					}
				}

				ctx.globalAlpha = flake.opacity;
				if (flake.crystalline) {
					const drawSize = flake.radius * 2.7;
					const cos = Math.cos(flake.rot);
					const sin = Math.sin(flake.rot);
					ctx.setTransform(cachedDpr * cos, cachedDpr * sin, -cachedDpr * sin, cachedDpr * cos, cachedDpr * flake.x, cachedDpr * flake.y);
					ctx.drawImage(crystalSprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
					ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0);
				} else {
					const r = flake.radius * 1.4;
					ctx.drawImage(orbSprite, flake.x - r, flake.y - r, r * 2, r * 2);
				}
			}

			ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0);
			ctx.globalAlpha = 1;

			if (bankDirty && bankCtx) {
				bankRedrawTimer += dt;
				if (bankRedrawTimer >= BANK_REDRAW_INTERVAL_S) {
					renderSnowBankToCache(bankCtx, heights, backHeights, sparkles, width, cachedDpr, palette);
					bankDirty = false;
					bankRedrawTimer = 0;
				}
			}

			if (bankCtx && bankCanvas.width > 0) {
				ctx.drawImage(bankCanvas, 0, height - BANK_CANVAS_HEIGHT, width, BANK_CANVAS_HEIGHT);
			}
		},
	};
}
