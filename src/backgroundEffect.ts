import { BackgroundEffect } from './settings';
import { mountCardToppers } from './effects/cardTopper';
import { getThemePalette } from './effects/drift';
import { createSakuraRenderer } from './effects/sakura';
import { createSnowRenderer } from './effects/snow';

const TARGET_FRAME_MS = 1000 / 24;
const MAX_BG_DPR = 1;

/**
 * Mounts an atmospheric snow or sakura background effect behind the dashboard cards
 * along with matching accumulation toppers on each card.
 * Returns a cleanup callback that disconnects observers and stops animation frames.
 */
export function mountBackgroundEffect(root: HTMLElement, effect: BackgroundEffect): () => void {
	if (effect === 'none') return () => {};

	const stage = root.createDiv({
		cls: 'om-bg-stage',
		attr: { 'aria-hidden': 'true' },
	});
	root.prepend(stage);
	const layer = stage.createDiv({ cls: 'om-bg-layer' });
	const canvas = layer.createEl('canvas', { cls: 'om-bg-canvas' });
	const ctx = canvas.getContext('2d');
	if (!ctx) {
		stage.remove();
		return () => {};
	}

	const dpr = Math.min(window.devicePixelRatio || 1, MAX_BG_DPR);
	let palette = getThemePalette();
	const renderer = effect === 'snow' ? createSnowRenderer(palette) : createSakuraRenderer(palette);
	const cardToppers = mountCardToppers(root, effect, palette);

	let width = 0;
	let height = 0;
	let isVisible = true;

	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let reducedMotion = motionQuery.matches;

	const resize = (): void => {
		// Only the sticky, viewport-sized layer is ever visible, so never size the
		// canvas to the full scrollable content of the dashboard.
		const nextWidth = root.clientWidth;
		const nextHeight = Math.min(root.clientHeight, window.innerHeight);
		if (nextWidth <= 0 || nextHeight <= 0) return;
		if (nextWidth === width && nextHeight === height) return;
		width = nextWidth;
		height = nextHeight;
		canvas.width = Math.floor(width * dpr);
		canvas.height = Math.floor(height * dpr);
		canvas.setCssProps({ width: `${width}px`, height: `${height}px` });
		renderer.resize(width, height, dpr);
	};

	const renderFrame = (dt: number, elapsed: number): void => {
		if (width <= 0 || height <= 0) return;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, height);
		renderer.render(ctx, dt, elapsed);
	};

	let rafId = 0;
	let running = true;
	let lastRenderTime = performance.now();
	let elapsed = 0;

	const stopLoop = (): void => {
		if (rafId) {
			window.cancelAnimationFrame(rafId);
			rafId = 0;
		}
	};

	const tick = (now: number): void => {
		if (!running || !canvas.isConnected) return;
		if (document.hidden || !isVisible || reducedMotion) {
			rafId = 0;
			return;
		}
		const deltaMs = now - lastRenderTime;
		if (deltaMs >= TARGET_FRAME_MS) {
			const dt = Math.min(0.06, Math.max(0, deltaMs / 1000));
			lastRenderTime = now;
			elapsed += dt;
			renderFrame(dt, elapsed);
		}
		rafId = window.requestAnimationFrame(tick);
	};

	const startLoop = (): void => {
		if (!running || rafId || document.hidden || !isVisible) return;
		if (reducedMotion) {
			renderFrame(0, 0);
			return;
		}
		lastRenderTime = performance.now();
		rafId = window.requestAnimationFrame(tick);
	};

	const onVisibilityChange = (): void => {
		if (document.hidden) stopLoop();
		else startLoop();
	};

	const onMotionChange = (event: MediaQueryListEvent): void => {
		reducedMotion = event.matches;
		if (reducedMotion) stopLoop();
		startLoop();
	};

	const intersectionObserver = new IntersectionObserver((entries) => {
		const entry = entries[0];
		if (!entry) return;
		isVisible = entry.isIntersecting;
		if (isVisible) startLoop();
		else stopLoop();
	});
	intersectionObserver.observe(layer);

	const themeObserver = new MutationObserver(() => {
		const next = getThemePalette();
		if (next.isDark === palette.isDark) return;
		palette = next;
		renderer.setPalette(palette, dpr);
		cardToppers.setPalette(palette);
		if (reducedMotion) renderFrame(0, 0);
	});
	themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

	const resizeObserver = new ResizeObserver(() => {
		resize();
		if (reducedMotion) renderFrame(0, 0);
	});
	resizeObserver.observe(root);

	document.addEventListener('visibilitychange', onVisibilityChange);
	motionQuery.addEventListener('change', onMotionChange);

	resize();
	startLoop();

	return () => {
		running = false;
		stopLoop();
		intersectionObserver.disconnect();
		resizeObserver.disconnect();
		themeObserver.disconnect();
		document.removeEventListener('visibilitychange', onVisibilityChange);
		motionQuery.removeEventListener('change', onMotionChange);
		cardToppers.destroy();
		stage.remove();
	};
}
