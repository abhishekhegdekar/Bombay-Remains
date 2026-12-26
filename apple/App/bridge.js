// The page's side of the bridge, put in before the game starts (see GameBridge.swift). The game asks for
// things through window.BombayApp, as it does in the Android app: src/platform/nativeApp.ts.
(() => {
  const { facts, saves } = __START__;
  const say = (name, more = {}) => window.webkit.messageHandlers.bombay.postMessage({ name, ...more });

  window.BombayApp = {
    facts: () => JSON.stringify(facts),
    getSave: (key) => saves[key] ?? null,
    putSave: (key, value) => {
      if (saves[key] === value) return;
      saves[key] = value;
      say('put', { key, value });
    },
    removeSave: (key) => {
      delete saves[key];
      say('remove', { key });
    },
    keepScreenOn: (on) => say('awake', { on }),
    open: (url) => {
      say('open', { url });
      return true;
    },
    saveFile: (name, type, base64) => say('file', { file: name, type, base64 }),
    canRumble: () => facts.motors === true,
    rumble: (ms, strong, weak) => {
      if (!facts.motors) return false;
      say('rumble', { ms, strong, weak });
      return true;
    },
    /** Story Mode is played with the screen on its side; a Mac's always is. */
    turn: (on) => {
      if (facts.os !== 'ios') return false;
      say('turn', { on });
      return true;
    },
    exit: () => say('exit'),
    isFullScreen: () => facts.fullScreen === true,
    fullScreen: (on) => say('fullScreen', { on }),
    /** The app says that something changed: the heat, Low Power Mode, a controller, full screen. */
    told: (news) => {
      Object.assign(facts, news);
      window.bombayApp?.state(facts);
    },
  };

  // An iPhone's motor: web views have no way to it.
  if (facts.phoneMotor) {
    navigator.vibrate = (pattern) => {
      say('buzz', { pattern: [pattern].flat() });
      return true;
    };
  }

  // A Mac's mouse, held for looking around: web views can't lock the pointer, but the app can hold it still.
  if (facts.os === 'mac') {
    let held = null;
    const hold = (el) => {
      if (held === el) return;
      held = el;
      say('holdMouse', { on: el !== null });
      document.dispatchEvent(new Event('pointerlockchange'));
    };
    Object.defineProperty(document, 'pointerLockElement', { get: () => held });
    Element.prototype.requestPointerLock = function () {
      hold(this);
      return Promise.resolve();
    };
    document.exitPointerLock = () => hold(null);
    // As in a browser, Esc first gives the mouse back; the page hears of that, not of the key.
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !held) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      hold(null);
    }, true);
    window.addEventListener('blur', () => hold(null));
  }
})();
