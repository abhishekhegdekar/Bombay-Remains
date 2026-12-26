import { FramePacer, type FrameCap } from '../systems/frameRate';

/**
 * Fixed 60 Hz update with an accumulator. The frame delta is clamped to 100 ms,
 * so a lag spike or returning to the tab never makes objects jump through each other.
 * Drawing is paced to the frame cap (60 or 30 fps); the update rate never changes.
 */
export const STEP = 1 / 60;
const MAX_FRAME = 0.1;

/**
 * Draw ahead (the app for Apple's devices): the game's step and picture are made in a task of their own
 * right after the browser has shown the last one, not in the moment it asks for the next. Safari's engine
 * waits for a picture to be finished on the chip before it goes on, so script and drawing in one go took
 * turns and came out over 16.7 ms together; this way the chip has the whole time between two pictures.
 */
export const pacing = {
  ahead: false,
  /** Nothing moves and nothing is drawn: the card that asks to turn the phone is up. */
  held: false,
};

export interface Loop {
  stop(): void;
}

export function startLoop(
  update: (dt: number) => void,
  render: (alpha: number, frameDt: number) => void,
  cap: () => FrameCap = () => 60,
): Loop {
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  let running = true;
  const pacer = new FramePacer();
  /** The time the picture now asked for belongs to; null once it is made. */
  let asked: number | null = null;
  const later = new MessageChannel();
  later.port1.onmessage = () => {
    if (asked === null || !running) return;
    const now = asked;
    asked = null;
    make(now);
  };

  const frame = (now: number): void => {
    if (!running) return;
    if (!pacer.due(now, cap())) {
      raf = requestAnimationFrame(frame);
      return;
    }
    if (pacing.ahead) {
      // (Asked for before the work, or a slow picture would cost the next turn as well.)
      raf = requestAnimationFrame(frame);
      asked = now;
      later.port2.postMessage(0);
      return;
    }
    make(now);
    raf = requestAnimationFrame(frame);
  };
  const make = (now: number): void => {
    let frameDt = (now - last) / 1000;
    last = now;
    if (frameDt > MAX_FRAME) frameDt = MAX_FRAME;
    if (frameDt < 0) frameDt = 0;
    if (pacing.held) return;
    acc += frameDt;
    while (acc >= STEP) {
      update(STEP);
      acc -= STEP;
    }
    render(acc / STEP, frameDt);
  };
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      later.port1.close();
    },
  };
}
