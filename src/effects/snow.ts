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

function createSnowflake(width: number, height: number, fromTop: boolean): Snowflake {
	const radius = 1.6 + Math.random() * 3.1;
	return {
		x: Math.random() * width,
		y: fromTop ? -12 - Math.random() * 30 : Math.random() * Math.max(1, height - DRIFT_BASE_MAX),
		radius,
		vy: 22 + Math.random() * 34 + radius * 2.2,
		vx: (Math.random() - 0.5) * 14,
		swayAmp: 8 + Math.random() * 18,
		swayFreq: 0.7 + Math.random() * 1.1,
		phase: Math.random() * Math.PI * 2,
		rot: Math.random() * Math.PI * 2,
		rotSpeed: (Math.random() - 0.5) * 0.9,
		opacity: 0.48 + Math.random() * 0.45,
		crystalline: radius > 3.3 && Math.random() < 0.45,
	};
}

function drawSnowflake(ctx: CanvasRenderingContext2D, flake: Snowflake): void {
	ctx.save();
	ctx.translate(flake.x, flake.y);
	ctx.globalAlpha = flake.opacity;

	if (flake.crystalline) {
		ctx.rotate(flake.rot);
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
		ctx.lineWidth = Math.max(0.8, flake.radius * 0.24);
		ctx.lineCap = 'round';
		const r = flake.radius * 1.35;
		for (let i = 0; i < 6; i++) {
			ctx.rotate(Math.PI / 3);
			ctx.beginPath();
			ctx.moveTo(0, 0);
			ctx.lineTo(0, -r);
			ctx.moveTo(0, -r * 0.55);
			ctx.lineTo(-r * 0.24, -r * 0.78);
			ctx.moveTo(0, -r * 0.55);
			ctx.lineTo(r * 0.24, -r * 0.78);
			ctx.stroke();
		}
	} else {
		const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, flake.radius * 1.4);
		grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
		grad.addColorStop(0.55, 'rgba(246, 250, 255, 0.75)');
		grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
		ctx.fillStyle = grad;
		ctx.beginPath();
		ctx.arc(0, 0, flake.radius * 1.4, 0, Math.PI * 2);
		ctx.fill();
	}

	ctx.restore();
}

function drawSnowBank(
	ctx: CanvasRenderingContext2D,
	heights: number[],
	sparkles: Sparkle[],
	width: number,
	height: number,
	palette: ThemePalette,
): void {
	const backHeights = heights.map((h, i) => h + 4 + Math.sin(i * 0.45) * 2.5);
	traceDriftPath(ctx, backHeights, width, height);
	ctx.fillStyle = palette.snowBack;
	ctx.fill();

	traceDriftPath(ctx, heights, width, height);
	const grad = ctx.createLinearGradient(0, height - DRIFT_MAX, 0, height);
	grad.addColorStop(0, palette.snowTop);
	grad.addColorStop(1, palette.snowBottom);
	ctx.fillStyle = grad;
	ctx.fill();

	ctx.beginPath();
	ctx.moveTo(0, height - (heights[0] ?? DRIFT_BASE_MIN));
	for (let i = 0; i < heights.length - 1; i++) {
		const x0 = (i / (heights.length - 1)) * width;
		const x1 = ((i + 1) / (heights.length - 1)) * width;
		const y0 = height - (heights[i] ?? DRIFT_BASE_MIN);
		const y1 = height - (heights[i + 1] ?? DRIFT_BASE_MIN);
		ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
	}
	ctx.lineTo(width, height - (heights[heights.length - 1] ?? DRIFT_BASE_MIN));
	ctx.strokeStyle = palette.snowRim;
	ctx.lineWidth = 1.25;
	ctx.stroke();

	for (const s of sparkles) {
		const x = s.u * width;
		const y = height - sampleDrift(heights, s.u) + s.offset;
		ctx.fillStyle = `rgba(255, 255, 255, ${s.alpha})`;
		ctx.beginPath();
		ctx.arc(x, y, s.radius, 0, Math.PI * 2);
		ctx.fill();
	}
}

/** Creates the falling snowflake simulation with an accumulating bottom snow bank. */
export function createSnowRenderer(initialPalette: ThemePalette): EffectRenderer {
	const heights = createDriftMap();
	const sparkles: Sparkle[] = Array.from({ length: 16 }, () => ({
		u: Math.random(),
		offset: 2 + Math.random() * 7,
		radius: 0.9 + Math.random() * 1.1,
		alpha: 0.45 + Math.random() * 0.45,
	}));
	let palette = initialPalette;
	let width = 0;
	let height = 0;
	let snowflakes: Snowflake[] = [];

	return {
		resize(nextWidth, nextHeight) {
			width = nextWidth;
			height = nextHeight;
			const count = clamp(Math.round((width * height) / 11000), 45, 130);
			snowflakes = Array.from({ length: count }, () => createSnowflake(width, height, false));
		},
		setPalette(nextPalette) {
			palette = nextPalette;
		},
		render(ctx, dt, elapsed) {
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
						depositDrift(heights, u, 0.45);
						snowflakes[i] = createSnowflake(width, height, true);
						continue;
					}
				}
				drawSnowflake(ctx, flake);
			}
			drawSnowBank(ctx, heights, sparkles, width, height, palette);
		},
	};
}
