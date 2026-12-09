import { BackgroundEffect } from './settings';
import { mountCardToppers } from './effects/cardTopper';
import { getThemePalette } from './effects/drift';
import { createSakuraRenderer } from './effects/sakura';
import { createSnowRenderer } from './effects/snow';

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

	const dpr = window.devicePixelRatio || 1;
	let palette = getThemePalette();
	const renderer = effect === 'snow' ? createSnowRenderer(palette) : createSakuraRenderer(palette);
	const cardToppers = mountCardToppers(root, effect, palette);

	let width = 0;
	let height = 0;

	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let reducedMotion = motionQuery.matches;

	const resize = (): void => {
		const nextWidth = Math.max(1, root.clientWidth);
		const nextHeight = Math.max(1, root.clientHeight);
		if (nextWidth === width && nextHeight === height) return;
		width = nextWidth;
		height = nextHeight;
		layer.setCssProps({ height: `${height}px` });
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
	let lastTime = performance.now();
	let elapsed = 0;

	const tick = (now: number): void => {
		if (!running || !canvas.isConnected) return;
		if (document.hidden || reducedMotion) {
			rafId = 0;
			return;
		}
		const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
		lastTime = now;
		elapsed += dt;
		renderFrame(dt, elapsed);
		rafId = window.requestAnimationFrame(tick);
	};

	const startLoop = (): void => {
		if (!running || rafId || document.hidden) return;
		if (reducedMotion) {
			renderFrame(0, 0);
			return;
		}
		lastTime = performance.now();
		rafId = window.requestAnimationFrame(tick);
	};

	const onVisibilityChange = (): void => {
		if (document.hidden) {
			if (rafId) {
				window.cancelAnimationFrame(rafId);
				rafId = 0;
			}
			return;
		}
		startLoop();
	};

	const onMotionChange = (event: MediaQueryListEvent): void => {
		reducedMotion = event.matches;
		if (reducedMotion && rafId) {
			window.cancelAnimationFrame(rafId);
			rafId = 0;
		}
		startLoop();
	};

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
		if (rafId) window.cancelAnimationFrame(rafId);
		resizeObserver.disconnect();
		themeObserver.disconnect();
		document.removeEventListener('visibilitychange', onVisibilityChange);
		motionQuery.removeEventListener('change', onMotionChange);
		cardToppers.destroy();
		stage.remove();
	};
}
