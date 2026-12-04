import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { openFullscreenSettings, closeFullscreenSettings, normalView, physicsReady, physicsState, syntheticAudio } from '../physics-state.mjs';
import { meterPoint, watchReadoutExpiry } from '../meter-input.mjs';

test('iPhone sensor denial preserves mouse input and gravity continues after Stop', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await syntheticAudio(page, 'denied');
  await page.addInitScript(() => {
    window.sensorRequests = [];
    for (const name of ['DeviceMotionEvent', 'DeviceOrientationEvent']) {
      Object.defineProperty(window[name], 'requestPermission', { value: () => {
        window.sensorRequests.push({ name, active: navigator.userActivation.isActive });
        return Promise.resolve('denied');
      } });
    }
  });
  // Keep eight physical balls and a real generated-playback context. A controlled
  // analysis frame lifts every source together; moving balls must not need to
  // find a strong tone before this Stop/physics ownership test can run.
  await page.addInitScript(() => localStorage.setItem('musical-lights-display-v1',
    JSON.stringify({ version: 1, balls: [8, 2.64, 19.2] })));
  await page.goto('http://127.0.0.1:8101/advanced/');
  await physicsReady(page); await normalView(page);
  await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.balls.count)).toBe(8);
  await expect(page.locator('.input-source')).toHaveValue('microphone');
  await page.locator('.diagnostics-controls').evaluate(node => { node.open = true; });
  await page.locator('.input-source').selectOption('generated');
  await page.locator('.tone-kind').selectOption('exercise');
  await page.locator('.tone-level').fill('-12');
  await page.getByRole('checkbox', { name: 'Phone motion', exact: true }).click();
  await expect.poll(() => page.evaluate(() => Math.max(...document.querySelector('#dancinglights').physics.previewLevels))).toBeGreaterThan(0);
  // Check denied-sensor mouse input before playback so the pointer cannot
  // consume a short free-fall opportunity after the observer sees it.
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  const box = await page.locator('#dancinglights canvas').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  expect(await page.evaluate(() => document.querySelector('#dancinglights').physics.input[27])).toBe(1);
  await page.mouse.move(0, 0);
  const stop = page.locator('.review-stop');
  await stop.evaluate(button => button.addEventListener('click', () => {
    // Capture at the actual Stop event so protocol latency cannot consume the
    // fall before its starting height is measured. Capture before the normal
    // Stop handler clears the controlled source input.
    const { current, layout } = document.querySelector('#dancinglights').physics;
    window.physicsAtStop = { tick: current[2], barMax: current[layout[17] + 1], baseline: current[layout[17] + 5], travel: current[layout[17] + 6], idlePeak: Math.max(...document.querySelector('#dancinglights').physics.previewLevels), sources: Array.from(document.querySelector('#dancinglights').physics.input.slice(0, 24)), balls: Array.from({ length: current[layout[30]] }, (_, i) => {
      const offset = 3 + i * layout[8];
      return { y: current[offset + 1], radius: current[offset + 7] };
    }) };
  }, { once: true, capture: true }));
  // Observe authoritative snapshots before Play. A slow action receipt or
  // render callback must not consume the flight before this test can see it.
  await stop.evaluate(button => {
    const view = document.querySelector('#dancinglights').physics;
    window.stopFlightObservations = [];
    const observe = ({ data }) => {
      if (data.type !== 'snapshot') return;
      // The view's earlier message handler has already published this snapshot.
      const { current, layout } = view;
      if (view.card.dataset.audioState !== 'playing') return;
      const idlePeak = Math.max(...view.previewLevels);
      const travel = current[layout[17] + 6];
      const clearance = current[layout[17] + 5] + Math.max(travel * .5, travel * idlePeak + .01);
      const balls = Array.from({ length: current[layout[30]] }, (_, i) => {
        const offset = 3 + i * layout[8];
        return { x: current[offset], y: current[offset + 1], radius: current[offset + 7] };
      });
      if (window.stopFlightObservations.length < 1000)
        window.stopFlightObservations.push({ tick: current[2], clearance, balls, levels: Array.from(view.input.slice(0, 24)) });
      // Observe the held controller input, never an incidental real-PCM flight.
      if (button.disabled || !view.input.subarray(0, 24).every(level => level === 1)
          || !balls.some(ball => ball.y > ball.radius + clearance)) return;
      window.playbackAtStop = { state: view.card.dataset.audioState,
        kind: view.report.audioState.kind, context: window.testContext.state, listening: view.card.querySelector('input.listening-toggle').checked };
      view.worker.removeEventListener('message', observe);
      button.click();
    };
    view.worker.addEventListener('message', observe);
    window.cancelStopFlightObserver = () => view.worker.removeEventListener('message', observe);
  });
  try {
    await page.locator('.review-start').click();
    await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state', 'playing');
    await page.evaluate(() => {
      // Use the existing controller fixture. Keep its real AudioContext running
      // and the physics clock live; replace only incoming analysis frames.
      window.freezeClock = true; window.audioNow = window.testContext.currentTime;
      window.sendBars(Array(24).fill(1));
    });
    await page.waitForFunction(() => !!window.physicsAtStop, undefined, { timeout: 5000 });
  } finally {
    await page.evaluate(() => window.cancelStopFlightObserver?.());
  }
  const stopped = await page.evaluate(() => window.physicsAtStop);
  expect(await page.evaluate(() => window.playbackAtStop)).toEqual({ state: 'playing', kind: 'exercise', context: 'running', listening: false });
  await expect.poll(() => page.evaluate(() => document.querySelector('.audio-card').dataset.audioState)).toBe('stopped');
  expect(await page.evaluate(() => document.querySelector('#dancinglights').physics.idle)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.testContext.state)).toBe('closed');
  await expect(page.locator('.mic-status')).toBeEmpty();
  const calls = await page.evaluate(() => window.sensorRequests);
  expect(calls).toHaveLength(2);
  expect(calls.every(call => call.active)).toBe(true);
  expect(stopped.sources).toEqual(Array(24).fill(1));
  expect(stopped.barMax).toBeGreaterThan(0);
  expect(stopped.balls.some(ball => ball.y > ball.radius + stopped.baseline + Math.max(stopped.travel * .5, stopped.travel * stopped.idlePeak + .01))).toBe(true);
  await expect.poll(async () => (await physicsState(page)).tick).toBeGreaterThan(stopped.tick + 10);
  try {
    await expect.poll(async () => (await physicsState(page)).balls.some((ball, i) => ball.position[1] < stopped.balls[i].y - .005)).toBe(true);
  } catch (error) {
    await info.attach('stop-gravity-state.json', { body: JSON.stringify({ stopped, current: await physicsState(page),
      visual: await page.evaluate(() => { const v = document.querySelector('#dancinglights').physics; return { idle: v.idle, input: Array.from(v.input), audio: v.card.dataset.audioState }; }) }), contentType: 'application/json' });
    throw error;
  }
  await expect(page.getByRole('checkbox', { name: 'Listening', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toBeEmpty();
  expect(errors).toEqual([]);
});

async function drag(page, dx, dy) {
  // Playwright's WebKit transport supports touch taps, but no touch drags.
  // Exercise native pointer capture here with a mouse; touch-screen covers
  // trusted touch streams, cancellation, and multi-touch in Chromium.
  const box = await page.getByRole('meter').nth(12).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + 150;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
}

test('a tapped band shows its color and frequency above the graph for three seconds', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:8101');
  await physicsReady(page); await normalView(page);
  await expect(page.getByRole('meter')).toHaveCount(24);
  // Test color and expiry on a stationary source. Native scrolling target
  // identity is covered by touch-screen, which reads the actual pointer-down.
  await page.locator('.scroll-lights').uncheck();
  await page.locator('.display-controls > summary').click();
  await page.locator('.camera-motion').uncheck();
  await page.locator('.display-controls > summary').click();
  await page.locator('.spectrum-panel').scrollIntoViewIfNeeded();
  const frame = await page.evaluate(() => document.querySelector('#dancinglights').physics.metrics.frames);
  // Closing settings and scrolling the page can reproject the pointer surfaces.
  // Confirm the stopped phase and camera in a fresh drawing before choosing a hit.
  await page.waitForFunction(frame => {
    const v = document.querySelector('#dancinglights').physics;
    return !v.resizePending && v.metrics.frames > frame + 1 && v.input[33] === 0
      && v.rotation === v.cameraBase && v.current[v.layout[20]] === v.previous?.[v.layout[20]];
  }, frame, { timeout: 5000 });
  // Use native timers: Playwright Clock returns IDs above the Web IDL i32
  // range, so a WASM clearTimeout cannot cancel those synthetic IDs.
  const bands = page.getByRole('meter');
  const readout = page.getByRole('tooltip');
  const firstHit = await meterPoint(page, bands.first());
  await page.touchscreen.tap(firstHit.x, firstHit.y);
  await expect(readout).toBeVisible();
  await expect(readout).toHaveText(firstHit.label);
  const swatch = readout.locator('.frequency-swatch');
  const renderedColor = (await swatch.evaluate(node => getComputedStyle(node).backgroundColor)).match(/[\d.]+/g).map(Number);
  firstHit.color.match(/[\d.]+/g).map(Number).forEach((channel, i) => expect(renderedColor[i]).toBeCloseTo(channel, 5));
  const box = await readout.boundingBox();
  const graph = await page.locator('#dancinglights').boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(graph.y);
  await page.waitForTimeout(1500);
  await expect(readout).toBeVisible();
  const lastHit = await meterPoint(page, bands.last());
  await page.touchscreen.tap(lastHit.x, lastHit.y);
  const selectedAt = await page.evaluate(() => performance.now());
  await expect(readout).toHaveText(lastHit.label);
  await page.waitForTimeout(2000);
  // The first tap's deadline has passed; it must not hide the second label.
  await expect(readout).toBeVisible();
  await expect(readout).toBeHidden({ timeout: 1500 });
  const elapsed = await page.evaluate(() => performance.now()) - selectedAt;
  expect(elapsed).toBeGreaterThanOrEqual(2900);
  expect(elapsed).toBeLessThan(3600);
  // Sticky touch hover or focus must not bring the expired readout back.
  await page.waitForTimeout(300);
  await expect(readout).toBeHidden();
  const readExpiry = await watchReadoutExpiry(page);
  await page.touchscreen.tap(lastHit.x, lastHit.y);
  await expect(readout).toBeVisible();
  expect(await readExpiry()).toEqual(['pending']);
  await page.getByRole('link', { name: 'About', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'About Musical Lights', exact: true })).toBeVisible();
  await expect.poll(readExpiry).toEqual(['cancelled']);
  expect(errors).toEqual([]);
});

test('iPhone fullscreen shows only the live lights without the native API', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
    Element.prototype.requestFullscreen = undefined;
    window.inputRequests = 0;
    const Context = window.AudioContext;
    window.AudioContext = class extends Context {
      constructor(...args) { super(...args); window.sourceContext = this; }
    };
    MediaDevices.prototype.getUserMedia = async () => {
      window.inputRequests++;
      const context = window.sourceContext;
      const oscillator = context.createOscillator();
      const destination = context.createMediaStreamDestination();
      oscillator.connect(destination); oscillator.start();
      window.sourceStream = destination.stream;
      return destination.stream;
    };
  });
  await page.goto('http://127.0.0.1:8101');
  await physicsReady(page); await normalView(page);
  const expand = page.getByRole('button', { name: 'Fullscreen', exact: true });
  await expect(expand).toBeEnabled();
  await page.getByRole('checkbox', { name: 'Listening', exact: true }).check();
  await expect(page.locator('.listening-toggle')).toBeEnabled();
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state', 'playing');
  await expect(page.locator('.mic-status')).toBeEmpty();
  await expect.poll(() => page.getByRole('meter').evaluateAll(nodes => nodes.some(node => Number(node.getAttribute('aria-valuenow')) > 0))).toBe(true);
  await expand.scrollIntoViewIfNeeded();
  const initialScroll = await page.evaluate(() => scrollY);
  await expand.tap();
  const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true });
  await expect(exit).toBeVisible();
  await expect(page.locator('.site-header')).toBeHidden();
  await expect(page.locator('.calibration-controls')).toBeHidden();
  await expect(page.locator('.control-note')).toBeHidden();
  await expect(page.locator('.wake-status')).toBeHidden();
  await openFullscreenSettings(page);
  await expect(page.locator('.frame-rate')).toHaveText(/^\d+ FPS$/);
  await page.locator('.frame-rate').scrollIntoViewIfNeeded();
  await expect(page.locator('.frame-rate')).toBeInViewport({ ratio: 1 });
  for (const label of ['Listening', 'Phone motion', 'Scroll lights', 'Identify song']) {
    await expect(page.getByRole('checkbox', { name: label, exact: true })).toBeVisible();
  }
  await closeFullscreenSettings(page);
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await expect(page.locator('#dancinglights')).toBeInViewport({ ratio: 1 });
  for (const viewport of [{ width: 390, height: 664 }, { width: 844, height: 390 }, { width: 390, height: 664 }]) {
    await page.setViewportSize(viewport);
    await expect.poll(async () => (await page.locator('.audio-card').boundingBox()).height).toBe(viewport.height);
    await openFullscreenSettings(page);
    await page.locator('.audio-controls').scrollIntoViewIfNeeded();
    const graph = await page.locator('#dancinglights').boundingBox();
    expect(graph.height).toBeGreaterThan(160);
    expect(graph.y + graph.height).toBe(viewport.height);
    const modal = await page.locator('.fullscreen-settings').boundingBox();
    expect(modal.y + modal.height).toBeLessThanOrEqual(viewport.height / 2);
    await closeFullscreenSettings(page);
    await expect(exit).toBeInViewport({ ratio: 1 });
  }
  await page.screenshot({ path: 'test-results/iphone-lights-only.png' });
  expect(await page.evaluate(() => inputRequests)).toBe(1);
  expect(await page.evaluate(() => sourceStream.getTracks()[0].readyState)).toBe('live');
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  // A tap, sideways drag, or short drag cannot exit.
  for (const gesture of [[0, 0], [100, 90], [0, 79]]) {
    await drag(page, ...gesture);
    await expect(page.locator('.audio-card')).toHaveAttribute('data-expanded', '');
  }
  // Use the fixed Exit control in the top tap area. Safari can suppress
  // document-level gesture events after it changes the viewport.
  await exit.tap();
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page.locator('.calibration-controls')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Listening', exact: true })).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
  await page.getByRole('checkbox', { name: 'Listening', exact: true }).uncheck();
  expect(await page.evaluate(() => sourceStream.getTracks()[0].readyState)).toBe('ended');
  await expect.poll(() => page.evaluate(() => sourceContext.state)).toBe('closed');
  expect(errors).toEqual([]);
});

test('fullscreen frequency labels expire below the toolbar and keyboard users can reach Exit', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }));
  await page.goto('http://127.0.0.1:8101');
  await physicsReady(page); await normalView(page);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).tap();
  await expect(page.locator('.fullscreen-hint')).toHaveCount(0);
  const hit = await meterPoint(page, page.getByRole('meter').nth(12));
  await page.touchscreen.tap(hit.x, hit.y);
  const readout = page.getByRole('tooltip');
  await expect(readout).toHaveText(hit.label);
  await expect(readout).toBeInViewport({ ratio: 1 });
  const box = await readout.boundingBox();
  const toolbar = await page.locator('.fullscreen-toolbar').boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
  expect(box.y + box.height).toBeLessThanOrEqual(await page.evaluate(() => innerHeight / 2));
  await expect(readout).toBeHidden({ timeout: 3500 });
  await expect(page.locator('.fullscreen-hint')).toHaveCount(0);
  // Traverse the toolbar in reverse visual order to reach Exit from the bars.
  await page.getByRole('meter').first().focus();
  for (const control of [page.getByRole('button', { name: 'Settings', exact: true }),
    page.getByRole('checkbox', { name: 'Listening', exact: true }),
    page.getByRole('checkbox', { name: 'Phone motion', exact: true }),
    page.locator('.rotate-display')]) {
    await page.keyboard.press('Shift+Tab');
    await expect(control).toBeFocused();
  }
  await page.keyboard.press('Shift+Tab');
  const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true });
  await expect(exit).toBeFocused();
  await expect(exit).toHaveCSS('clip-path', 'none');
  await expect(exit).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.locator('.site-header')).toBeVisible();
});

test('a rejected native fullscreen request still expands the page and Escape exits', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: true });
    Element.prototype.requestFullscreen = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await page.goto('http://127.0.0.1:8101');
  await physicsReady(page); await normalView(page);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Exit fullscreen', exact: true })).toBeVisible();
  await openFullscreenSettings(page);
  await expect(page.getByRole('checkbox', { name: 'Listening', exact: true })).toBeVisible();
  await closeFullscreenSettings(page);
  await expect(page.locator('.screen-error')).toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Fullscreen', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Listening', exact: true })).toBeInViewport();
  await expect(page.locator('.site-header')).toBeVisible();
});

test('browser back closes the expanded view and restores the page', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  });
  await page.goto('http://127.0.0.1:8101/about');
  await page.getByRole('link', { name: 'Home', exact: true }).tap();
  await physicsReady(page); await normalView(page);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).tap();
  await expect(page.locator('.audio-card')).toHaveAttribute('data-expanded', '');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'About Musical Lights', exact: true })).toBeVisible();
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page.locator('[data-expanded]')).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe('hidden');
});

test('fullscreen transitions keep live audio and bounded simulation delay', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
    // Match the seed in the standalone fullscreen timing workload.
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = values => {
      if (values instanceof Uint32Array && values.length === 1) {
        values[0] = 1;
        return values;
      }
      return random(values);
    };
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:8101/advanced/');await physicsReady(page); await normalView(page);
  await page.locator('.diagnostics-controls').evaluate(node => { node.open = true; });
  await page.locator('.input-source').selectOption('generated');
  await page.locator('.review-start').click();
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#dancinglights').physics.report.acceptanceWorkload())).toBe(true);
  await page.locator('.diagnostics-controls').evaluate(node => { node.open = false; });
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.sceneVisible)).toBe(true);
  await page.waitForTimeout(2000);
  await page.evaluate(()=>{
    const v=document.querySelector('#dancinglights').physics;
    window.transitionIdentity={worker:v.worker,renderer:v.renderer,session:v.report.audioState.sessionId};
    v.recordTiming=true;window.transitionBefore={...v.metrics};window.transitionFrames=[];window.transitionRunning=true;
    let previous=performance.now();
    const record=now=>{transitionFrames.push({frame:now-previous,height:v.current[1],requested:v.input[32],debt:v.metrics.debt,age:v.metrics.snapshotAgeMs});previous=now;if(transitionRunning)requestAnimationFrame(record)};
    requestAnimationFrame(record);
  });
  await page.waitForTimeout(500);
  await page.getByRole('button',{name:'Fullscreen',exact:true}).tap();
  await page.waitForTimeout(1500);
  await page.setViewportSize({width:844,height:390});await page.waitForTimeout(1500);
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(1500);
  await page.getByRole('button',{name:'Exit fullscreen',exact:true}).tap();await page.waitForTimeout(1500);
  const data=await page.evaluate(()=>{
    transitionRunning=false;const v=document.querySelector('#dancinglights').physics;
    const original=v.renderer.setSize;let allocations=0;v.renderer.setSize=(...args)=>{allocations++;return original.apply(v.renderer,args)};
    v.measure();v.measure();v.renderer.setSize=original;
    return{same:v.worker===transitionIdentity.worker&&v.renderer===transitionIdentity.renderer&&v.report.audioState.sessionId===transitionIdentity.session,
      overloads:v.metrics.overloadTicks-transitionBefore.overloadTicks,discarded:v.metrics.discardedSimulationMs,allocations,frames:transitionFrames};
  });
  expect(data.same).toBe(true);expect(data.discarded).toBe(0);expect(data.allocations).toBe(0);
  expect(data.frames.some(f=>Math.abs(f.height-f.requested)>.01)).toBe(true);
  expect(data.frames.at(-1).height).toBeCloseTo(data.frames.at(-1).requested,5);
  expect(Math.max(...data.frames.map(f=>f.debt))).toBeLessThan(100);
  expect(Math.max(...data.frames.map(f=>f.age))).toBeLessThan(100);
  // Changing music can still reach the contact limit; isolated resize overloads
  // are covered by the native constant-input regression, not hidden here.
});

// Always retain worker execution, scheduling, collision work and resize evidence,
// including when an assertion above fails.
test.afterEach(async ({ page }, info) => {
  const timing = await page.evaluate(() => {
    const v = document.querySelector('#dancinglights')?.physics;
    return { seed: v?.seed, layout: v?.layout, timing: v?.timing, metrics: v?.metrics, transitions: window.transitionFrames,
      current: v?.current && Array.from(v.current), input: v?.input && Array.from(v.input),
      audio: v?.report?.audioState, idle: v?.idle, preview: v?.previewLevels && Array.from(v.previewLevels),
      stopObservations: window.stopFlightObservations, stopped: window.physicsAtStop };
  }).catch(error => ({ error: String(error) }));
  const path = info.outputPath('physics-timing.json');
  await writeFile(path, JSON.stringify(timing));
  await info.attach('physics-timing', { path, contentType: 'application/json' });
});
