import {
	clamp,
	createDriftMap,
	depositDrift,
	DRIFT_BASE_MAX,
	DRIFT_MAX,
	EffectRenderer,
	sampleDrift,
	ThemePalette,
	traceDriftPath,
} from './drift';

interface SakuraPetal {
	x: number;
	y: number;
	size: number;
	vy: number;
	vx: number;
	swayAmp: number;
	swayFreq: number;
	phase: number;
	rot: number;
	rotSpeed: number;
	flipPhase: number;
	flipSpeed: number;
	opacity: number;
	colorIndex: number;
}

const CARPET_CANVAS_HEIGHT = 68;
const MAX_SAKURA_STAMPS = 240;
const PETAL_SPRITE_SIZE = 32;
const PETAL_SPRITE_REF = 10;

function resetSakuraPetal(petal: SakuraPetal, width: number, height: number, fromTop: boolean, paletteSize: number): void {
	petal.x = Math.random() * width;
	petal.y = fromTop ? -14 - Math.random() * 35 : Math.random() * Math.max(1, height - DRIFT_BASE_MAX);
	petal.size = 5.5 + Math.random() * 5;
	petal.vy = 24 + Math.random() * 28;
	petal.vx = 8 + Math.random() * 18;
	petal.swayAmp = 12 + Math.random() * 24;
	petal.swayFreq = 0.8 + Math.random() * 1.1;
	petal.phase = Math.random() * Math.PI * 2;
	petal.rot = Math.random() * Math.PI * 2;
	petal.rotSpeed = (Math.random() - 0.5) * 1.6;
	petal.flipPhase = Math.random() * Math.PI * 2;
	petal.flipSpeed = 1.4 + Math.random() * 2.2;
	petal.opacity = 0.72 + Math.random() * 0.25;
	petal.colorIndex = Math.floor(Math.random() * paletteSize);
}

function createSakuraPetal(width: number, height: number, fromTop: boolean, paletteSize: number): SakuraPetal {
	const petal: SakuraPetal = {
		x: 0,
		y: 0,
		size: 7,
		vy: 30,
		vx: 12,
		swayAmp: 18,
		swayFreq: 1,
		phase: 0,
		rot: 0,
		rotSpeed: 0,
		flipPhase: 0,
		flipSpeed: 2,
		opacity: 0.85,
		colorIndex: 0,
	};
	resetSakuraPetal(petal, width, height, fromTop, paletteSize);
	return petal;
}

export function drawSakuraPetal(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	size: number,
	rot: number,
	tiltY: number,
	opacity: number,
	fillColor: string,
	strokeColor: string,
): void {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(rot);
	ctx.scale(1, tiltY);
	ctx.globalAlpha = opacity;

	ctx.beginPath();
	ctx.moveTo(0, size * 0.58);
	ctx.bezierCurveTo(-size * 0.75, size * 0.18, -size * 0.72, -size * 0.62, -size * 0.16, -size * 0.62);
	ctx.lineTo(0, -size * 0.36);
	ctx.lineTo(size * 0.16, -size * 0.62);
	ctx.bezierCurveTo(size * 0.72, -size * 0.62, size * 0.75, size * 0.18, 0, size * 0.58);
	ctx.closePath();

	ctx.fillStyle = fillColor;
	ctx.fill();
	ctx.strokeStyle = strokeColor;
	ctx.lineWidth = 0.65;
	ctx.stroke();
	ctx.restore();
}

function buildPetalSprites(palette: ThemePalette): HTMLCanvasElement[] {
	return palette.sakuraColors.map((color) => {
		const sprite = createEl('canvas');
		sprite.width = PETAL_SPRITE_SIZE;
		sprite.height = PETAL_SPRITE_SIZE;
		const sctx = sprite.getContext('2d');
		if (sctx) {
			drawSakuraPetal(
				sctx,
				PETAL_SPRITE_SIZE / 2,
				PETAL_SPRITE_SIZE / 2,
				PETAL_SPRITE_REF,
				0,
				1,
				1,
				color,
				palette.sakuraStroke,
			);
		}
		return sprite;
	});
}

function populateSakuraCarpet(
	carpetCtx: CanvasRenderingContext2D,
	heights: number[],
	width: number,
	dpr: number,
	palette: ThemePalette,
): void {
	carpetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
	carpetCtx.clearRect(0, 0, width, CARPET_CANVAS_HEIGHT);

	traceDriftPath(carpetCtx, heights, width, CARPET_CANVAS_HEIGHT);
	const grad = carpetCtx.createLinearGradient(0, CARPET_CANVAS_HEIGHT - DRIFT_MAX, 0, CARPET_CANVAS_HEIGHT);
	grad.addColorStop(0, palette.sakuraBaseTop);
	grad.addColorStop(1, palette.sakuraBaseBottom);
	carpetCtx.fillStyle = grad;
	carpetCtx.fill();

	const initialPetals = clamp(Math.round(width * 0.36), 140, 420);
	for (let i = 0; i < initialPetals; i++) {
		const u = Math.random();
		const localH = sampleDrift(heights, u);
		const color = palette.sakuraColors[i % palette.sakuraColors.length] ?? '#f9b4cb';
		drawSakuraPetal(
			carpetCtx,
			u * width,
			CARPET_CANVAS_HEIGHT - Math.random() * Math.max(4, localH - 2),
			5 + Math.random() * 5,
			Math.random() * Math.PI * 2,
			0.45 + Math.random() * 0.45,
			0.82 + Math.random() * 0.16,
			color,
			palette.sakuraStroke,
		);
	}
}

/** Creates the falling sakura petal simulation with sprite caching and an accumulating pink petal carpet. */
export function createSakuraRenderer(initialPalette: ThemePalette): EffectRenderer {
	const heights = createDriftMap();
	const carpetCanvas = createEl('canvas');
	const carpetCtx = carpetCanvas.getContext('2d');
	let palette = initialPalette;
	let sprites = buildPetalSprites(palette);
	let width = 0;
	let height = 0;
	let cachedDpr = 1;
	let petals: SakuraPetal[] = [];
	let stamps = 0;

	const rebuildCarpet = (dpr: number): void => {
		if (!carpetCtx || width <= 0) return;
		cachedDpr = dpr;
		carpetCanvas.width = Math.floor(width * dpr);
		carpetCanvas.height = Math.floor(CARPET_CANVAS_HEIGHT * dpr);
		stamps = 0;
		populateSakuraCarpet(carpetCtx, heights, width, dpr, palette);
	};

	return {
		resize(nextWidth, nextHeight, dpr) {
			width = nextWidth;
			height = nextHeight;
			const count = clamp(Math.round((width * height) / 17000), 20, 48);
			petals = Array.from({ length: count }, () =>
				createSakuraPetal(width, height, false, palette.sakuraColors.length),
			);
			rebuildCarpet(dpr);
		},
		setPalette(nextPalette, dpr) {
			palette = nextPalette;
			sprites = buildPetalSprites(palette);
			rebuildCarpet(dpr);
		},
		render(ctx, dt, elapsed) {
			const spriteDrawSize = PETAL_SPRITE_SIZE;
			const spriteHalf = spriteDrawSize / 2;

			for (let i = 0; i < petals.length; i++) {
				const petal = petals[i];
				if (!petal) continue;
				if (dt > 0) {
					petal.y += petal.vy * dt;
					petal.x += (petal.vx + Math.sin(elapsed * petal.swayFreq + petal.phase) * petal.swayAmp) * dt;
					petal.rot += petal.rotSpeed * dt;
					petal.flipPhase += petal.flipSpeed * dt;
					if (petal.x < -20) petal.x = width + 20;
					if (petal.x > width + 20) petal.x = -20;

					const u = clamp(petal.x / width, 0, 1);
					if (petal.y >= height - sampleDrift(heights, u) + 3) {
						depositDrift(heights, u, 0.55);
						if (carpetCtx && stamps < MAX_SAKURA_STAMPS) {
							const color = palette.sakuraColors[petal.colorIndex] ?? '#f9b4cb';
							const tiltY = 0.4 + Math.abs(Math.cos(petal.flipPhase)) * 0.5;
							const stampY = CARPET_CANVAS_HEIGHT - sampleDrift(heights, u) + Math.random() * 5;
							drawSakuraPetal(
								carpetCtx,
								petal.x,
								stampY,
								petal.size * 0.9,
								petal.rot,
								tiltY,
								petal.opacity,
								color,
								palette.sakuraStroke,
							);
							stamps += 1;
						}
						resetSakuraPetal(petal, width, height, true, palette.sakuraColors.length);
						continue;
					}
				}

				const sprite = sprites[petal.colorIndex];
				if (!sprite) continue;
				const scale = petal.size / PETAL_SPRITE_REF;
				const tiltY = 0.35 + Math.abs(Math.cos(petal.flipPhase)) * 0.65;
				const cos = Math.cos(petal.rot);
				const sin = Math.sin(petal.rot);
				ctx.globalAlpha = petal.opacity;
				ctx.setTransform(
					cachedDpr * cos * scale,
					cachedDpr * sin * scale,
					-cachedDpr * sin * scale * tiltY,
					cachedDpr * cos * scale * tiltY,
					cachedDpr * petal.x,
					cachedDpr * petal.y,
				);
				ctx.drawImage(sprite, -spriteHalf, -spriteHalf, spriteDrawSize, spriteDrawSize);
			}

			ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0);
			ctx.globalAlpha = 1;

			if (carpetCtx && carpetCanvas.width > 0) {
				ctx.drawImage(carpetCanvas, 0, height - CARPET_CANVAS_HEIGHT, width, CARPET_CANVAS_HEIGHT);
			}
		},
	};
}
