import { siteCopy } from '../content/site-copy';

/**
 * The hero photo slideshow (docs/DESIGN.md, "Hero slideshow"). Without JavaScript the first photo
 * simply stays put and the controls stay hidden.
 *
 * - Crossfades every 7 seconds, and never by itself under prefers-reduced-motion.
 * - Pauses while the pointer or keyboard focus is on it, while it is off screen and while the tab
 *   is hidden. Stops for good once the visitor picks a photo (WCAG 2.2.2).
 * - The caption is announced only when the visitor changes photos, never during autoplay.
 */

const ADVANCE_MS = 7000;
const SWIPE_PX = 40;

interface Parts {
  readonly root: HTMLElement;
  readonly slides: readonly HTMLElement[];
  readonly dots: readonly HTMLButtonElement[];
  readonly caption: HTMLElement;
  readonly captionText: HTMLElement;
  readonly credit: HTMLElement | null;
  readonly toggle: HTMLButtonElement;
}

interface State {
  index: number;
  playing: boolean;
  onScreen: boolean;
  held: boolean;
  timer: number;
}

interface Controller {
  readonly show: (target: number, byVisitor: boolean) => void;
  readonly setPlaying: (playing: boolean) => void;
  readonly schedule: () => void;
}

function findParts(root: HTMLElement): Parts | undefined {
  const caption = root.querySelector<HTMLElement>('[data-slide-caption]');
  const captionText = root.querySelector<HTMLElement>('[data-slide-caption-text]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-slide-toggle]');
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
  if (caption === null || captionText === null || toggle === null || slides.length < 2) {
    return undefined;
  }
  return {
    root,
    slides,
    caption,
    captionText,
    toggle,
    credit: root.querySelector<HTMLElement>('[data-slide-credit]'),
    dots: [...root.querySelectorAll<HTMLButtonElement>('[data-slide-dot]')],
  };
}

function createController(parts: Parts, state: State): Controller {
  const schedule = (): void => {
    window.clearInterval(state.timer);
    if (state.playing && state.onScreen && !state.held && !document.hidden) {
      state.timer = window.setInterval(() => {
        show(state.index + 1, false);
      }, ADVANCE_MS);
    }
  };
  const setPlaying = (playing: boolean): void => {
    state.playing = playing;
    parts.toggle.setAttribute('aria-label', playing ? siteCopy.hero.pause : siteCopy.hero.play);
    parts.toggle.dataset.state = playing ? 'playing' : 'paused';
    parts.caption.setAttribute('aria-live', playing ? 'off' : 'polite');
    schedule();
  };
  const show = (target: number, byVisitor: boolean): void => {
    const count = parts.slides.length;
    state.index = ((target % count) + count) % count;
    parts.slides.forEach((slide, i) => {
      slide.classList.toggle('is-on', i === state.index);
      slide.toggleAttribute('inert', i !== state.index);
    });
    parts.dots.forEach((dot, i) => {
      dot.setAttribute('aria-current', String(i === state.index));
    });
    const current = parts.slides[state.index];
    parts.captionText.textContent = current?.dataset.caption ?? '';
    if (parts.credit !== null) parts.credit.textContent = current?.dataset.credit ?? '';
    if (byVisitor) setPlaying(false);
  };
  return { show, setPlaying, schedule };
}

function listenToControls(parts: Parts, state: State, controller: Controller): void {
  const goTo = (target: number) => (): void => {
    controller.show(target, true);
  };
  parts.root.querySelector('[data-slide-prev]')?.addEventListener('click', () => {
    goTo(state.index - 1)();
  });
  parts.root.querySelector('[data-slide-next]')?.addEventListener('click', () => {
    goTo(state.index + 1)();
  });
  parts.dots.forEach((dot, i) => {
    dot.addEventListener('click', goTo(i));
  });
  parts.toggle.addEventListener('click', () => {
    controller.setPlaying(!state.playing);
  });
  let startX: number | undefined;
  parts.root.addEventListener('pointerdown', (event) => {
    startX = event.pointerType === 'mouse' ? undefined : event.clientX;
  });
  parts.root.addEventListener('pointerup', (event) => {
    if (startX !== undefined && Math.abs(event.clientX - startX) > SWIPE_PX) {
      goTo(state.index + (event.clientX < startX ? 1 : -1))();
    }
    startX = undefined;
  });
}

function pauseWhenAway(parts: Parts, state: State, controller: Controller): void {
  const hold = (held: boolean) => (): void => {
    state.held = held;
    controller.schedule();
  };
  parts.root.addEventListener('pointerenter', hold(true));
  parts.root.addEventListener('pointerleave', hold(false));
  parts.root.addEventListener('focusin', hold(true));
  parts.root.addEventListener('focusout', hold(false));
  document.addEventListener('visibilitychange', controller.schedule);
  new IntersectionObserver(([entry]) => {
    state.onScreen = entry?.isIntersecting ?? false;
    controller.schedule();
  }).observe(parts.root);
}

export function initSlideshows(): void {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const root of document.querySelectorAll<HTMLElement>('[data-slideshow]')) {
    const parts = findParts(root);
    if (parts === undefined) continue;
    root.querySelector<HTMLElement>('[data-slide-controls]')?.removeAttribute('hidden');
    const state: State = {
      index: 0,
      playing: !reduceMotion,
      onScreen: false,
      held: false,
      timer: 0,
    };
    const controller = createController(parts, state);
    listenToControls(parts, state, controller);
    pauseWhenAway(parts, state, controller);
    controller.show(0, false);
    controller.setPlaying(state.playing);
  }
}
