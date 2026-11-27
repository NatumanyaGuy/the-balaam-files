import { MediaQuery } from 'svelte/reactivity';

/**
 * Svelte transitions run from JavaScript, so layout.css's prefers-reduced-motion rule
 * (which shortens CSS animations) does not reach them. Pass every transition duration
 * through `motion()`: 0 when the device asks for reduced motion.
 */
export const reducedMotion = new MediaQuery('prefers-reduced-motion: reduce', false);

export function motion(ms: number): number {
	return reducedMotion.current ? 0 : ms;
}
