import { expect } from '@playwright/test';
import { clickControlAtHitPoint } from './control-input.mjs';

// Explicitly leave the mobile default when a fixture tests the normal page.
export async function normalView(page) {
  const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true });
  if (await exit.isVisible()) await clickControlAtHitPoint(page, exit);
}
// Fullscreen controls share the page's nodes inside the top-half dialog.
export async function openFullscreenSettings(page) {
  if (await page.locator('.audio-card').getAttribute('data-expanded') === null) return;
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  if (!await dialog.isVisible()) await clickControlAtHitPoint(page, page.getByRole('button', { name: 'Settings', exact: true }));
  await expect(dialog).toBeVisible();
}
export async function closeFullscreenSettings(page) {
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  if (await dialog.isVisible()) await clickControlAtHitPoint(page, page.getByRole('button', { name: 'Close settings', exact: true }));
  await expect(dialog).not.toBeVisible();
}
// Sample real viewport intersections after each scroll without taking a DOM
// trace snapshot for every intermediate scroll/expect transport round trip.
export async function scrollingIntersections(page, selectors, { checkVisibleTogether = false } = {}) {
  return page.evaluate(async ({ selectors, checkVisibleTogether }) => {
    const result = {};
    const nodes = new Map(selectors.map(selector => [selector, document.querySelector(selector)]));
    const names = new Map(Array.from(nodes, ([selector, node]) => [node, selector]));
    for (const [selector, node] of nodes) {
      if (Object.hasOwn(result, selector)) continue;
      node.scrollIntoView({ block: 'center' });
      await new Promise(resolve => {
        const observer = new IntersectionObserver(entries => {
          for (const entry of entries) {
            if (entry.target === node || entry.intersectionRatio > 0) {
              result[names.get(entry.target)] = entry.intersectionRatio;
            }
          }
          if (Object.hasOwn(result, selector)) {
            observer.disconnect(); resolve();
          }
        });
        observer.observe(node);
        if (checkVisibleTogether) {
          for (const [other, control] of nodes) {
            if (control !== node && !Object.hasOwn(result, other)) observer.observe(control);
          }
        }
      });
    }
    return result;
  }, { selectors, checkVisibleTogether });
}
export async function physicsReady(page) {
  // One browser call waits for both initial and advancing state. Separate
  // protocol/trace snapshots can stall a busy software renderer between waits.
  const pageErrors = [];
  const collectError = error => { if (pageErrors.length < 4) pageErrors.push({ message: error.message.slice(0, 1000), stack: error.stack?.slice(0, 1500) }); };
  page.on('pageerror', collectError);
  try {
    await page.waitForFunction(() => new Promise(resolve => {
      const deadline = performance.now() + 5000;
      let received;
      const sample = () => {
        const view = document.querySelector('#dancinglights')?.physics;
        if (view?.current) {
          // A reset restarts the tick. Compare fresh receipts on the host clock.
          received ??= view.received;
          if (view.ready && !view.closed && !view.lost && !view.notice.persistent
            && view.current[2] > 0 && view.received > received) {
            resolve(true); return;
          }
        }
        // The worker can advance while the software renderer delays animation frames.
        if (performance.now() < deadline) setTimeout(sample, 50);
        else resolve(false);
      };
      sample();
    }), null, { timeout: 5000, polling: 50 });
  } catch (error) {
    const state = await page.evaluate(() => {
      const view = document.querySelector('#dancinglights')?.physics;
      return {
        visibility: document.visibilityState, view: !!view,
        ready: view?.ready, closed: view?.closed, lost: view?.lost, layoutLength: view?.layout?.length,
        notice: view?.notice?.persistent, tick: view?.current?.[2],
        receiptAge: view?.received == null ? null : performance.now() - view.received,
        inflight: view?.inflight, metrics: view?.metrics,
        resources: performance.getEntriesByType('resource').slice(-8).map(entry => ({
          path: new URL(entry.name).pathname, duration: entry.duration,
          responseEnd: entry.responseEnd,
        })),
      };
    }).catch(failure => ({ diagnosticError: failure.message }));
    const workers = await Promise.all(page.workers().map(async worker => {
      let timer;
      try {
        const state = await Promise.race([
          worker.evaluate(() => ({
            resources: performance.getEntriesByType('resource').slice(-4).map(entry => ({
              path: new URL(entry.name).pathname, duration: entry.duration, responseEnd: entry.responseEnd,
            })),
          })).catch(error => ({ diagnosticError: error.message })),
          new Promise(resolve => { timer = setTimeout(() => resolve({ diagnosticError: 'Worker diagnostic did not respond within 1s' }), 1000); }),
        ]);
        return { path: new URL(worker.url()).pathname, ...state };
      } finally { clearTimeout(timer); }
    }));
    throw new Error(error.message + '\nPhysics readiness state: ' + JSON.stringify({ ...state, pageErrors, workers }), { cause: error });
  } finally { page.off('pageerror', collectError); }
}
export async function physicsState(page) {
  return page.evaluate(() => {
    const view = document.querySelector('#dancinglights').physics;
    const state = view.current, layout = view.layout;
    return { sidePlanes: Array.from(view.input.slice(68)), tick: state[2], height: state[1], ceiling: state[layout[17]], barMax: state[layout[17] + 1], baseline: state[layout[17] + 5], travel: state[layout[17] + 6], metrics: { ...view.metrics }, config: view.config,
      bars: Array.from(state.slice(layout[9], layout[10])), edges: Array.from(view.edges),
      balls: Array.from({ length: state[layout[30]] }, (_, i) => {
        const o = 3 + i * layout[8];
        return { position: Array.from(state.slice(o, o + 3)), rotation: Array.from(state.slice(o + 3, o + 7)),
          radius: state[o + 7], mass: state[o + 8], velocity: Array.from(state.slice(o + 9, o + 12)),
          color: Array.from(state.slice(o + 15, o + 18)), impulse: state[layout[11] + i] };
      }) };
  });
}
export async function syntheticAudio(page, permission = 'granted') {
  await page.addInitScript(({ permission }) => {
    const Context = window.AudioContext;
    window.AudioContext = class extends Context {
      constructor(...args) { super(...args); window.testContext = this; this.addEventListener('statechange', event => { if (window.freezeClock) event.stopImmediatePropagation(); }); }
      get currentTime() { return window.audioNow ?? super.currentTime; }
    };
    const Node = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Node {
      constructor(...args) {
        super(...args); window.testNode = this;
        this.port.addEventListener('message', event => {
          const { data } = event;
          // Once the fixture clock is frozen, delayed native snapshots must
          // not replace its explicit synthetic input. Errors still propagate.
          if (window.freezeClock && event.isTrusted && data.type === 'frame') {
            event.stopImmediatePropagation(); return;
          }
          if (data.type === 'frame') window.lastAnalysisTime = data.state[0];
        });
      }
    };
    window.resolveMotion = [];
    for (const name of ['DeviceMotionEvent', 'DeviceOrientationEvent']) {
      if (!window[name]) window[name] = class {};
      Object.defineProperty(window[name], 'requestPermission', { configurable: true,
        value: () => {
          // Model the initial Safari prompt's gesture requirement. Synthetic
          // sensor dispatch below still does not exercise the browser's gate.
          if (!navigator.userActivation.isActive) return Promise.reject(new DOMException('A gesture is required', 'NotAllowedError'));
          return permission === 'pending' ? new Promise(resolve => window.resolveMotion.push(resolve)) : Promise.resolve(permission);
        } });
    }
    MediaDevices.prototype.getUserMedia = async () => window.testContext.createMediaStreamDestination().stream;
    window.sendBars = (levels, edge = 0) => {
      // Partial frames use an end-exclusive clock, potentially one quantum
      // ahead of currentTime. Always supersede the last real/fake packet.
      const at = window.audioNow = Math.max(window.audioNow, window.lastAnalysisTime ?? 0) + .01;
      const state = new Float64Array(102); state.set([0, 1, .18], 99); state[0] = at; state[1] = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0; state[2] = 5;
      for (let i = 0; i < 24; i++) state.set([levels[i], levels[i], edge ? at : -1, 0], 3 + i * 4);
      window.testNode.port.dispatchEvent(new MessageEvent('message', { data: { type: 'frame', continuity: { segment: 0, missingSamples: 0, overlapSamples: 0, expectedSample: 0, receivedSample: 0, calibrationCancellations: 0 }, sones: 0, readouts: new Float64Array([-160, -160, 0, 1]), quantum: 128, sessionId: Number(document.querySelector('.audio-card').dataset.audioSession), state, clipped: 0 } }));
    };
  }, { permission });
}
export async function startFrozen(page) {
  await physicsReady(page);
  await openFullscreenSettings(page);
  // Most physics fixtures measure fixed source columns. Scrolling has its own
  // end-to-end checks and can be re-enabled explicitly after this helper.
  await page.locator('.scroll-lights').uncheck();
  await page.getByRole('checkbox', { name: 'Phone motion', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Listening', exact: true }).check();
  await expect(page.getByRole('checkbox', { name: 'Listening', exact: true })).toBeChecked();
  await expect(page.locator('.listening-toggle')).toBeEnabled();
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state', 'playing');
  await closeFullscreenSettings(page);
  await page.evaluate(async () => {
    // Controlled clock fixture suppresses the real interruption event.
    // These controller fixtures isolate note-driven motion from the decorative floor.
    // Suppress only the decorative floor in the worker input. Keep the live
    // microphone state, which also selects acoustic attack lighting.
    const worker = document.querySelector('#dancinglights').physics.worker;
    const postMessage = worker.postMessage.bind(worker);
    worker.postMessage = (message, ...args) => postMessage(
      message.type === 'pulse' ? { ...message, listening: false } : message, ...args);
    window.freezeClock = true;
    await window.testContext.suspend();
    await new Promise(resolve => setTimeout(resolve, 50));
    window.audioNow = window.testContext.currentTime;
  });
  // Idle audio can move bodies and scroll columns before capture starts. These
  // controlled fixtures require the original initial room and source phase.
  await page.evaluate(() => new Promise(resolve => {
    const view = document.querySelector('#dancinglights').physics;
    const reset = ({ data }) => {
      if (data.type !== 'reset') return;
      view.worker.removeEventListener('message', reset); resolve();
    };
    view.worker.addEventListener('message', reset);
    view.worker.postMessage({ type: 'reset', config: Array.from(view.config) });
  }));
  await physicsReady(page);
  await expect.poll(() => page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    return Math.max(...v.current.slice(v.layout[9], v.layout[10])) - v.current[v.layout[17] + 5];
  })).toBeLessThan(.0001);
}
