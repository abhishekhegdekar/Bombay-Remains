// A simulated standard-mapping controller injected into the page; nothing else touches input.
const INDEX = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
const init = (id) => {
  window.__pad = { id, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })), axes: [0, 0, 0, 0], connected: true, index: 0, mapping: 'standard', timestamp: 0, rumbles: [],
    vibrationActuator: { playEffect: (t, p) => { window.__pad.rumbles.push([t, p.duration, p.strongMagnitude]); return Promise.resolve('complete'); } } };
  navigator.getGamepads = () => [window.__pad];
};
module.exports = (p) => ({
  async attach(id) { await p.addInitScript(init, id); },
  async press(btn, hold = 120) {
    await p.evaluate((i) => { const b = window.__pad.buttons[i]; b.pressed = true; b.value = 1; }, INDEX[btn]);
    await p.waitForTimeout(hold);
    await p.evaluate((i) => { const b = window.__pad.buttons[i]; b.pressed = false; b.value = 0; }, INDEX[btn]);
    await p.waitForTimeout(250);
  },
  async trigger(btn, v) { await p.evaluate(([i, v]) => { const b = window.__pad.buttons[i]; b.value = v; b.pressed = v > 0.5; }, [INDEX[btn], v]); },
  async stick(x, y) { await p.evaluate(([x, y]) => { window.__pad.axes[0] = x; window.__pad.axes[1] = y; }, [x, y]); },
  async state() {
    return p.evaluate(() => {
      const vis = Array.from(document.querySelectorAll('section[id], div.overlay[id]')).filter((e) => !e.hidden && !e.closest('[hidden]') && e.getClientRects().length).map((e) => e.id);
      const a = document.activeElement;
      return { vis: vis.join(','), focus: a && a !== document.body ? (a.id || '') + ':' + (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) : '-', padClass: document.body.className };
    });
  },
});
