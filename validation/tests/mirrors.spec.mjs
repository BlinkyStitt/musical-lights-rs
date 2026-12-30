import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { openFullscreenSettings, closeFullscreenSettings, scrollingIntersections, physicsReady, syntheticAudio, startFrozen, normalView } from '../physics-state.mjs';

import { tempoMicrophone } from '../tempo-input.mjs';

const origin = 'http://127.0.0.1:8101';
async function normal(page) { await physicsReady(page); await normalView(page); }

test('bars continue above and below the physical room', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + '/advanced/'); await physicsReady(page); await normal(page);
  const samples = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    v.draw(performance.now());
    const hidden = [v.balls, v.sideBars.mesh, v.enclosure];
    hidden.forEach(mesh => mesh.visible = false);
    const target = new THREE.WebGLRenderTarget(32, 32), pixels = new Uint8Array(32 * 32 * 4), samples = [];
    const camera = new THREE.OrthographicCamera(-.01, .01, .01, -.01, .01, 10);
    try {
      for (const end of [0, 1]) {
        const index = end * v.layout[0] * 3, matrix = new THREE.Matrix4().fromArray(v.bars.instanceMatrix.array, index * 16);
        v.bars.count = 1; v.bars.setMatrixAt(0, matrix); v.bars.instanceMatrix.needsUpdate = true;
        const x = matrix.elements[12], y = end ? v.renderedEnclosureHeight + .25 : -.25;
        camera.position.set(x, y, 2); camera.lookAt(x, y, 0); camera.updateMatrixWorld();
        v.renderer.setRenderTarget(target); v.renderer.render(v.scene, camera);
        v.renderer.readRenderTargetPixels(target, 0, 0, 32, 32, pixels);
        samples.push(Array.from(pixels.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 4)));
      }
    } finally { hidden.forEach(mesh => mesh.visible = true); v.bars.count = v.layout[0] * 6; v.renderer.setRenderTarget(null); target.dispose(); v.draw(performance.now()); }
    return samples;
  });
  for (const pixel of samples) { expect(pixel[3]).toBe(255); expect(Math.max(...pixel.slice(0, 3))).toBeGreaterThan(100); }
});

test('off-screen bar culling preserves visible pixels across angles and depth settings', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(origin + '/advanced/'); await physicsReady(page); await normal(page);
  const evidence = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    const target = new THREE.WebGLRenderTarget(320, 240), pixels = new Uint8Array(320 * 240 * 4), evidence = [];
    const read = () => { v.renderer.readRenderTargetPixels(target, 0, 0, 320, 240, pixels); return pixels.slice(); };
    const render = () => { v.renderer.setRenderTarget(target); v.render(v.camera); return read(); };
    const current=v.current, previous=v.previous;
    v.current=current.slice(); v.previous=(previous??current).slice();
    try {
      for (const depth of [.2, .35, .48, .8, 1.2, 2]) for (const [angle, zoom, x, y] of [[-40, 25, 0, 0], [-10, 100, 50, 50], [0, 25, 50, 50], [10, 200, 100, 0], [40, 200, 100, 100]]) {
        v.current[v.layout[17]+4] = depth; v.previous[v.layout[17]+4] = depth;
        v.config[5] = depth; v.cameraParameters.set('cameraZoom', zoom); v.cameraParameters.set('cameraX', x); v.cameraParameters.set('cameraY', y); v.setCamera(angle); v.renderer.setRenderTarget(target);
        // Compare the production draw itself; an extra draw has no assertion.
        v.draw(performance.now());
        const visible = v.sideBars.mesh.count, actual = read();
        v.sideBars.update(v.layout); const all = v.sideBars.mesh.count, expected = render();
        let changed = 0;
        for (let i = 0; i < actual.length; i += 4) if (Math.abs(actual[i] - expected[i]) + Math.abs(actual[i + 1] - expected[i + 1]) + Math.abs(actual[i + 2] - expected[i + 2]) > 3) changed++;
        evidence.push({ angle, depth, zoom, x, y, visible, all, changed, validProjection: v.camera.projectionMatrix.elements.every(Number.isFinite) });
      }
    } finally { v.current=current; v.previous=previous; v.renderer.setRenderTarget(null); target.dispose(); }
    return evidence;
  });
  for (const sample of evidence) { expect(sample.changed, JSON.stringify(sample)).toBe(0); expect(sample.visible).toBeLessThanOrEqual(sample.all); expect(sample.validProjection).toBe(true); }
  expect(evidence.some(sample => sample.visible < sample.all)).toBe(true);
  await expect(page.getByRole('meter')).toHaveCount(24);
  await info.attach('bar-culling.json', { body: JSON.stringify(evidence), contentType: 'application/json' });
});

test('whole-bar clipping matches fragment-only clipping across depth, scroll and camera views', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(origin + '/advanced/'); await physicsReady(page); await normal(page);
  const evidence = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    const { barProjection } = await import(new URL(`${base}physics/enclosure.js`, document.baseURI));
    const target = new THREE.WebGLRenderTarget(320, 240), pixels = new Uint8Array(320 * 240 * 4), result = [];
    const meshes = [v.bars, v.sideBars.mesh], materials = meshes.map(mesh => mesh.material);
    const current = v.current, previous = v.previous; v.current = current.slice(); v.previous = (previous ?? current).slice();
    const references = materials.map(material => {
      const reference = material.clone();
      reference.onBeforeCompile = shader => {
        material.onBeforeCompile(shader);
        // Independent reference: rasterize every bar and let the established
        // fragment bounds discard it, including the background bank offset.
        shader.vertexShader = shader.vertexShader.replace(barProjection, barProjection.slice(0, barProjection.indexOf('float padding')));
      };
      reference.customProgramCacheKey = () => 'fragment-only-' + material.customProgramCacheKey();
      return reference;
    });
    const read = () => { v.renderer.readRenderTargetPixels(target, 0, 0, 320, 240, pixels); return pixels.slice(); };
    try {
      for (const depth of [.2, .35, .48, 1.2, 2]) for (const [angle, pan, phase] of [[-40, 0, 0], [-10, .5, .03], [0, .5, .6], [12, .5, 1.19], [40, 1, 23.999]]) {
        v.current[v.layout[20]] = phase; v.previous[v.layout[20]] = phase;
        v.current[v.layout[17]+4]=depth; v.previous[v.layout[17]+4]=depth; v.cameraPan.x = pan; v.setCamera(angle); v.renderer.setRenderTarget(target); v.draw(performance.now()); const actual = read();
        meshes.forEach((mesh, i) => { mesh.material = references[i]; }); v.render(v.camera); const expected = read();
        meshes.forEach((mesh, i) => { mesh.material = materials[i]; });
        let changed = 0;
        for (let i = 0; i < actual.length; i += 4) if (Math.abs(actual[i] - expected[i]) + Math.abs(actual[i + 1] - expected[i + 1]) + Math.abs(actual[i + 2] - expected[i + 2]) > 3) changed++;
        result.push({ depth, angle, pan, phase, changed });
      }
    } finally {
      meshes.forEach((mesh, i) => { mesh.material = materials[i]; }); references.forEach(material => material.dispose());
      v.current = current; v.previous = previous; v.cameraPan.reset(); v.setCamera(v.cameraBase); v.renderer.setRenderTarget(null); target.dispose();
    }
    return result;
  });
  for (const row of evidence) expect(row.changed, JSON.stringify(row)).toBe(0);
  await info.attach('whole-bar-clipping.json', { body: JSON.stringify(evidence), contentType: 'application/json' });
});

test('GPU backpressure keeps simulation and camera input active and resumes drawing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(origin + '/advanced/'); await physicsReady(page); await normal(page);
  const result = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics, gl = v.renderer.getContext();
    const original = gl.clientWaitSync;
    const frames = async count => { for (let i = 0; i < count; i++) await new Promise(resolve => requestAnimationFrame(resolve)); };
    gl.clientWaitSync = () => gl.TIMEOUT_EXPIRED;
    try {
      await frames(5); const start = { rendered: v.metrics.frames, tick: v.current[2], received: v.received, x: v.cameraPan.x };
      v.cameraPan.press({ key: 'd' }); await frames(15); v.cameraPan.clear();
      const blocked = { rendered: v.metrics.frames, tick: v.current[2], received: v.received, x: v.cameraPan.x, queued: v.gpuFrames.queued };
      gl.clientWaitSync = original; await frames(10);
      return { start, blocked, resumed: v.metrics.frames, stopped: !!v.notice.persistent };
    } finally { gl.clientWaitSync = original; v.cameraPan.clear(); }
  });
  expect(result.blocked.queued).toBe(2); expect(result.blocked.rendered).toBe(result.start.rendered);
  expect(result.blocked.tick).toBeGreaterThan(result.start.tick); expect(result.blocked.received).toBeGreaterThan(result.start.received);
  expect(result.blocked.x).toBeGreaterThan(result.start.x); expect(result.resumed).toBeGreaterThan(result.blocked.rendered); expect(result.stopped).toBe(false);
});

test('GPU backpressure releases an older frame while the newest frame is pending', async ({ page }) => {
  await page.goto(origin + '/advanced/'); await physicsReady(page); await normal(page);
  const result = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics, gl = v.renderer.getContext();
    const wait = gl.clientWaitSync, fence = gl.fenceSync;
    let latest;
    v.gpuFrames.clear();
    gl.fenceSync = function (...args) { latest = fence.apply(this, args); return latest; };
    // A deterministic completion schedule: the preceding submission finishes
    // while the latest stays pending. Exercise the actual render-loop gate.
    gl.clientWaitSync = sync => sync === latest ? gl.TIMEOUT_EXPIRED : gl.CONDITION_SATISFIED;
    const start = v.metrics.frames;
    try {
      for (let i = 0; i < 12; i++) await new Promise(resolve => requestAnimationFrame(resolve));
      return { frames: v.metrics.frames - start, queued: v.gpuFrames.queued };
    } finally { gl.clientWaitSync = wait; gl.fenceSync = fence; v.gpuFrames.clear(); }
  });
  expect(result.frames).toBe(12); expect(result.queued).toBe(2);
});

test('normal scenes fill a larger centered frame before and after fullscreen', async ({ page }) => {
  await syntheticAudio(page);
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const route of ['/', '/advanced/']) {
      await page.goto(origin + route); await physicsReady(page); await page.keyboard.press('Escape');
      for (let pass = 0; pass < 2; pass++) {
        await expect.poll(() => page.evaluate(() => {
          const v = document.querySelector('#dancinglights').physics;
          const graph = v.graph.getBoundingClientRect(), panel = v.graph.parentElement.getBoundingClientRect();
          return { normal: !v.card.hasAttribute('data-expanded'), centeredX: Math.abs(graph.x + graph.width / 2 - panel.x - panel.width / 2) < 1,
            centeredY: Math.abs(graph.y + graph.height / 2 - panel.y - panel.height / 2) < 1,
            sized: v.canvasWidth === graph.width && v.canvasHeight === graph.height,
            large: graph.height >= (innerWidth >= 1000 ? 500 : 320),
            bounded: v.canvas.width * v.canvas.height <= 200000,
            noOverflow: graph.x >= 0 && graph.right <= innerWidth };
        })).toEqual({ normal: true, centeredX: true, centeredY: true, sized: true, large: true, bounded: true, noOverflow: true });
        if (pass === 0) {
          await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
          await page.waitForFunction(() => {
            const card = document.querySelector('.audio-card');
            return card.hasAttribute('data-expanded') && (!document.fullscreenEnabled || document.fullscreenElement === card.closest('.visualizer-screen'));
          }, null, { timeout: 5000 });
          await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).press('Enter');
        }
      }
    }
  }
});

test('all nine bar banks share source lighting without internal wall partitions', async ({ page }) => {
  await syntheticAudio(page); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + '/advanced/'); await normal(page); await startFrozen(page);
  await page.evaluate(() => window.sendBars(Array(24).fill(.4), 1));
  await expect.poll(() => page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    return v.renderedHeight(0) / v.current[v.layout[17] + 1];
  })).toBeGreaterThan(.39);
  const result = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    v.draw(performance.now());
    const camera = new THREE.OrthographicCamera(-v.width * 4.5, v.width * 4.5, v.height / 2, -v.height / 2, .01, 20);
    camera.position.set(v.width / 2, v.height / 2, 2); camera.lookAt(v.width / 2, v.height / 2, 0); camera.updateMatrixWorld();
    v.sideBars.update(v.layout, camera, v.renderedDepth);
    const target = new THREE.WebGLRenderTarget(1440, 360), pixels = new Uint8Array(1440 * 360 * 4);
    try {
      v.renderer.setRenderTarget(target); v.renderer.render(v.scene, camera);
      v.renderer.readRenderTargetPixels(target, 0, 0, 1440, 360, pixels);
      const colors = [];
      for (let band = 0; band < 24; band++) {
        const source = v.bars.instanceMatrix.array;
        const rgb = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(box => {
          const point = new THREE.Vector3(source[band * 16 + 12] + box * v.width, v.renderedHeight(band) * .3, v.config[5] / 2).project(camera);
          const offset = (Math.floor((point.y + 1) * 180) * 1440 + Math.floor((point.x + 1) * 720)) * 4;
          return Array.from(pixels.slice(offset, offset + 3));
        });
        colors.push(rgb);
      }
      return { colors, walls: v.enclosure.count, wallWidth: v.enclosure.instanceMatrix.array[0],
        width: v.width, wallCenter: v.enclosure.instanceMatrix.array[12],
        outlines: v.scene.children.some(n => n.isLine), lights: v.scene.children.filter(n => n.isPointLight).length,
        copied: v.scene.children.some(mesh => mesh.geometry?.attributes.copyDepth) };
    } finally { v.renderer.setRenderTarget(null); target.dispose(); }
  });
  for (const banks of result.colors) {
    expect(Math.max(...banks[4])).toBeGreaterThan(150);
    for (const rgb of banks) expect(Math.max(...rgb.map((value, i) => Math.abs(value - banks[4][i])))).toBeLessThanOrEqual(3);
  }
  expect(result.walls).toBe(1); expect(result.wallWidth).toBeCloseTo(result.width * 9, 5);
  expect(result.wallCenter).toBeCloseTo(result.width / 2, 5);
  expect(result.outlines).toBe(false); expect(result.lights).toBe(0);
  expect(result.copied).toBe(false);
});

test('paired physical bars stay contained and visible without Quiet/Loud labels', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  await page.locator('.display-controls > summary').click();
  for (const angle of [-35, 0, 35]) {
    await page.locator('.camera-rotation').fill(String(angle));
    await expect.poll(() => page.evaluate(() => {
      const v = document.querySelector('#dancinglights').physics;
      const h = v.renderedEnclosureHeight;
      let error = 0;
      for (let i = 0; i < 24; i++) error = Math.max(error, Math.abs(v.renderedHeight(i) - v.renderedHeight(i, 1)));
      return { error: error < .00001, count: v.bars.count, base: v.card.dataset.barBase, fits: Math.max(...v.current.slice(v.layout[9], v.layout[10])) * 2 < h };
    })).toEqual({ error: true, count: 144, base: 'both', fits: true });
    const alignment = await page.evaluate(async () => {
      const v = document.querySelector('#dancinglights').physics;
      const base = document.querySelector('meta[name="musical-lights-assets"]').content;
      const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
      v.draw(performance.now());
      const h = v.current[v.layout[17]];
      const corners = Array.from({ length: 8 }, (_, i) => {
        const point = new THREE.Vector3(i & 1 ? v.width : 0, i & 2 ? h : 0, (i & 4 ? 1 : -1) * v.config[5] / 2).project(v.camera);
        return Math.max(Math.abs(point.x), Math.abs(point.y));
      });
      return { corners, labels: v.graph.querySelectorAll('.meter-guide').length };
    });
    expect(Math.max(...alignment.corners)).toBeLessThan(1);
    expect(alignment.labels).toBe(0);
  }
});

test('one faint outer coating preserves source pixels and bounded rendering at oblique views', async ({ page }, info) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  await page.locator('.display-controls > summary').click();
  // The grazing view also covers the equal-depth coating/bar boundary.
  for (const angle of [-35, 0, 35, 35.021]) {
    const state = await page.evaluate(async angle => {
      const v = document.querySelector('#dancinglights').physics;
      const base = document.querySelector('meta[name="musical-lights-assets"]').content;
      const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
      v.cameraBase = angle; v.setCamera(angle); v.draw(performance.now());
      const target = new THREE.WebGLRenderTarget(240, 160), pixels = new Uint8Array(240 * 160 * 4);
      const render = () => { v.renderer.setRenderTarget(target); v.render(v.camera); v.renderer.readRenderTargetPixels(target, 0, 0, 240, 160, pixels); return pixels.slice(); };
      const reflected = render(), passes = v.renderer.info.render.calls;
      v.enclosure.visible = false;
      const plain = render(); v.enclosure.visible = true;
      let changes = 0, coatingPixels = 0, sourcePixels = 0; const differences = [];
      for (let i = 0; i < pixels.length; i += 4) {
        const difference = Math.abs(reflected[i] - plain[i]) + Math.abs(reflected[i + 1] - plain[i + 1]) + Math.abs(reflected[i + 2] - plain[i + 2]);
        if (difference > 0) coatingPixels++;
        if (difference > 12) {
          changes++;
          if (differences.length < 32) differences.push({ x: i / 4 % 240, y: Math.floor(i / 4 / 240),
            reflected: Array.from(reflected.slice(i, i + 4)), plain: Array.from(plain.slice(i, i + 4)) });
        }
        if (plain[i] + plain[i + 1] + plain[i + 2] > 60) sourcePixels++;
      }
      const normals = v.enclosure.geometry.groups.map(group => new THREE.Vector3().fromBufferAttribute(v.enclosure.geometry.attributes.normal, v.enclosure.geometry.index.getX(group.start)).negate().toArray());
      const result = { changes, coatingPixels, sourcePixels, normals, walls: v.enclosure.geometry.groups.length,
        passes, targets: v.enclosure.count, pixels: v.canvas.width * v.canvas.height,
        negativeScales: new THREE.Matrix4().fromArray(v.enclosure.instanceMatrix.array).determinant() < 0 };
      if (changes) Object.assign(result, { differences, reflected: Array.from(reflected), plain: Array.from(plain),
        camera: { position: v.camera.position.toArray(), projection: v.camera.projectionMatrix.toArray() },
        room: { height: v.current[1], depth: v.config[5] }, gl: v.renderer.getContext().getContextAttributes() });
      v.renderer.setRenderTarget(null); target.dispose(); v.cameraBase = 0; v.setCamera(0); return result;
    }, angle);
    if (state.changes) {
      await info.attach(`coating-reflected-${angle}.rgba`, { body: Buffer.from(state.reflected), contentType: 'application/octet-stream' });
      await info.attach(`coating-plain-${angle}.rgba`, { body: Buffer.from(state.plain), contentType: 'application/octet-stream' });
      delete state.reflected; delete state.plain;
      await info.attach(`coating-difference-${angle}.json`, { body: JSON.stringify(state), contentType: 'application/json' });
    }
    expect(state.changes).toBe(0);
    expect(state.coatingPixels).toBeGreaterThan(0);
    expect(state.sourcePixels).toBeGreaterThan(200);
    expect(state.walls).toBe(6); expect(state.targets).toBe(1); expect(state.negativeScales).toBe(false);
    expect(state.pixels).toBeLessThanOrEqual(200000);
    expect(state.passes).toBeLessThanOrEqual(12);
    expect(state.normals[0][0]).toBeCloseTo(-1); expect(state.normals[1][0]).toBeCloseTo(1);
    await info.attach(`mirror-${angle}.json`, { body: JSON.stringify(state), contentType: 'application/json' });
  }
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  const timing = await page.evaluate(() => new Promise(resolve => {
    const view = document.querySelector('#dancinglights').physics;
    const start = performance.now(), initial = { ...view.metrics }, times = []; let previous = start;
    const sample = now => { times.push(now - previous); previous = now;
      if (now - start < 4000) requestAnimationFrame(sample);
      else resolve({ fps: times.length * 1000 / (now - start), p95FrameMs: times.toSorted((a,b)=>a-b)[Math.ceil(times.length*.95)-1],
        meanRenderMs: (view.metrics.renderMs-initial.renderMs)/(view.metrics.frames-initial.frames), physicalDevice: false });
    }; requestAnimationFrame(sample);
  }));
  await info.attach('mirror-frame-cost.json', { body: JSON.stringify(timing), contentType: 'application/json' });
  await writeFile(info.outputPath('mirror-frame-cost.json'), JSON.stringify(timing));
  await page.locator('#dancinglights').screenshot({ path: info.outputPath('mirror-front.png') });
  await page.locator('.camera-rotation').fill('35');
  await page.waitForTimeout(100);
  await page.locator('#dancinglights').screenshot({ path: info.outputPath('mirror-side.png') });
  expect(errors).toEqual([]);
});

test('opaque bars own the coating boundary across depth, scroll and grazing views', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  const evidence = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    const current = v.current, previous = v.previous, receive = v.worker.onmessage;
    const hidden = v.scene.children.filter(node => !node.isLight && ![v.bars, v.sideBars.mesh, v.enclosure].includes(node));
    const visibility = hidden.map(node => node.visible);
    cancelAnimationFrame(v.request); v.request = null; v.worker.onmessage = null;
    v.current = current.slice(); v.previous = current.slice();
    hidden.forEach(node => { node.visible = false; });
    const target = new THREE.WebGLRenderTarget(240, 160), pixels = new Uint8Array(240 * 160 * 4), rows = [];
    const render = () => { v.renderer.setRenderTarget(target); v.render(); v.renderer.readRenderTargetPixels(target, 0, 0, 240, 160, pixels); return pixels.slice(); };
    try {
      for (const depth of [.2, .48, 2]) for (const phase of [0, .03, .6]) for (const angle of [-35, 0, 35, 35.021]) {
        // Fixed snapshots retain real source geometry and shader lighting. Each
        // pair differs only in the outer coating; no moving balls or stars.
        for (const state of [v.current, v.previous]) {
          state[v.layout[17]] = 1.3011903762817383;
          state[v.layout[17] + 4] = depth; state[v.layout[20]] = phase;
          for (let i = 0; i < 24; i++) state[v.layout[9] + i] = .08 + .007 * (i % 5);
        }
        v.setCamera(angle); v.updateScene(performance.now());
        const coated = render(); v.enclosure.visible = false;
        const plain = render(); v.enclosure.visible = true;
        let sources = 0, changed = 0, maximum = 0;
        for (let i = 0; i < plain.length; i += 4) if (plain[i + 3] === 255 && Math.max(plain[i], plain[i + 1], plain[i + 2]) > 60) {
          sources++;
          const delta = Math.abs(coated[i] - plain[i]) + Math.abs(coated[i + 1] - plain[i + 1]) + Math.abs(coated[i + 2] - plain[i + 2]);
          if (delta) changed++; maximum = Math.max(maximum, delta);
        }
        rows.push({ depth, phase, angle, sources, changed, maximum });
        v.renderer.setRenderTarget(null); await new Promise(requestAnimationFrame);
      }
    } finally {
      v.enclosure.visible = true; v.renderer.setRenderTarget(null); target.dispose();
      hidden.forEach((node, i) => { node.visible = visibility[i]; });
      v.current = current; v.previous = previous; v.worker.onmessage = receive;
      v.request = requestAnimationFrame(v.animate);
    }
    return rows;
  });
  await info.attach('coating-source-boundary.json', { body: JSON.stringify(evidence), contentType: 'application/json' });
  for (const row of evidence) {
    expect(row.sources, JSON.stringify(row)).toBeGreaterThan(200);
    expect(row.changed, JSON.stringify(row)).toBe(0);
  }
});

test('Advanced saves bounded direction endpoints and curve without starting audio', async ({ page }) => {
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  await page.locator('.display-controls > summary').click();
  for (const [selector, value] of [['slow-bpm', '80'], ['fast-bpm', '180'], ['low-chance', '10'], ['high-chance', '70'], ['curve', '2']]) {
    await page.locator(`.direction-${selector}`).fill(value); await page.locator(`.direction-${selector}`).dispatchEvent('change');
  }
  expect(await page.evaluate(() => document.querySelector('.audio-card').preferences.directionOdds)).toEqual([80, 180, .1, .7, 2]);
  await page.locator('.direction-slow-bpm').fill('190'); await page.locator('.direction-slow-bpm').dispatchEvent('change');
  await expect(page.locator('.direction-error')).toContainText('increasing BPM');
  expect(await page.evaluate(() => document.querySelector('.audio-card').preferences.directionOdds)).toEqual([80, 180, .1, .7, 2]);
  await page.reload(); await physicsReady(page); await normal(page); await page.locator('.display-controls > summary').click();
  await expect(page.locator('.direction-curve')).toHaveValue('2');
  await page.locator('.display-reset').click();
  expect(await page.evaluate(() => document.querySelector('.audio-card').preferences.directionOdds)).toEqual([60, 200, .05, .5, 1]);
  await expect(page.locator('.tempo-readout')).toBeHidden();
  await expect(page.locator('.tempo-readout')).toHaveText('');
  await expect(page.locator('.tempo-readout')).toHaveAttribute('aria-live', 'off');
  await expect(page.locator('.listening-toggle')).not.toBeChecked();
});

test('physical depth changes preserve active audio and reset to the default without respawning balls', async ({ page }) => {
  await syntheticAudio(page); await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  await page.locator('.listening-toggle').check();
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','playing');
  await page.evaluate(() => { window.depthAudioFrames=0; const v=document.querySelector('#dancinglights').physics;
    window.depthMeshes=[v.balls,v.bars,v.sideBars.mesh,v.enclosure];
    v.card.addEventListener('audio-tempo',()=>window.depthAudioFrames++); });
  for (const cm of [20,48,100,200]) {
    await page.locator('.depth-slider').fill(String(cm));
    await page.locator('#dancinglights').scrollIntoViewIfNeeded();
    await expect.poll(()=>page.evaluate(()=>document.querySelector('#dancinglights').physics.renderedDepth)).toBeCloseTo(cm/100,5);
    expect(await page.evaluate(()=>{const v=document.querySelector('#dancinglights').physics;
      return {balls:v.balls.count,capacity:v.sideBars.capacity,same:[v.balls,v.bars,v.sideBars.mesh,v.enclosure].every((mesh,i)=>mesh===window.depthMeshes[i])};
    })).toEqual({balls:2,capacity:400,same:true});
  }
  await expect.poll(()=>page.evaluate(()=>window.depthAudioFrames)).toBeGreaterThan(5);
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','playing');
  await page.locator('.display-controls > summary').click(); await page.locator('.display-reset').click();
  await expect(page.locator('.depth-slider')).toHaveValue('48');
  await expect.poll(()=>page.evaluate(()=>{const v=document.querySelector('#dancinglights').physics;return v.current[v.layout[17]+4];})).toBeCloseTo(.48,5);
  // Reset is below the scene. Resume drawing before sampling rendered geometry.
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#dancinglights').physics.renderedDepth)).toBeCloseTo(.48,5);
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','playing');
});

test('idle hides tempo and actual silent microphone PCM stays at 60 BPM', async ({ page }) => {
  await syntheticAudio(page); await page.goto(`${origin}/advanced/`); await physicsReady(page);
  await openFullscreenSettings(page);
  await expect(page.locator('.tempo-readout')).toBeHidden();
  await page.locator('.listening-toggle').check();
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state', 'playing');
  await expect(page.locator('.tempo-readout')).toBeVisible();
  await expect(page.locator('.tempo-readout')).toHaveText('60 BPM');
  await page.locator('.listening-toggle').uncheck();
  await expect(page.locator('.tempo-readout')).toBeHidden(); await expect(page.locator('.tempo-readout')).toHaveText('');
});

test('full-size background boxes repeat all source bands beside the physical center box', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  const results = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    v.draw(performance.now());
    const target = new THREE.WebGLRenderTarget(240, 160), pixels = new Uint8Array(240 * 160 * 4);
    const render = () => { v.renderer.setRenderTarget(target); v.render(v.camera); v.renderer.readRenderTargetPixels(target, 0, 0, 240, 160, pixels); return pixels.slice(); };
    const results = [];
    try {
      for (const angle of [-40, 40]) {
        v.setCamera(angle); v.draw(performance.now());
        const center=new THREE.Vector3(v.width/2,v.visibleHeight/2,0);
        v.camera.position.sub(center).multiplyScalar(9).add(center); v.camera.lookAt(center); v.camera.updateMatrixWorld();
        v.sideBars.update(v.layout,v.camera,v.renderedDepth);
        const copy = render();
        // Hide only the new outer banks. Keep background and lighting identical.
        for (let i = 0; i < v.sideBars.mesh.count; i++)
          if (Math.abs(v.sideBars.offsets[i]) > 2 * v.width + .00001) v.sideBars.mesh.instanceMatrix.array[i * 16 + 12] += 1000;
        v.sideBars.mesh.instanceMatrix.needsUpdate = true;
        const withoutOuter = render();
        v.sideBars.update(v.layout, v.camera, v.renderedDepth);
        v.sideBars.mesh.visible = false;
        const without = render(); v.sideBars.mesh.visible = true;
        // Inspect the complete source bank contract independently of the
        // camera's submitted subset. Pixel equivalence covers culling above.
        v.sideBars.update(v.layout);
        const offsets = [...v.sideBars.offsets.slice(0,v.sideBars.mesh.count)];
        const bands = [...v.sideBars.sourceBands.slice(0,v.sideBars.mesh.count)];
        const tips = bands.map((band,i)=>Math.abs(v.sideBars.mesh.instanceMatrix.array[i*16+5])-v.renderedHeight(band));
        results.push({ angle, outerChanged: copy.reduce((n,x,i)=>n+Number(Math.abs(x-withoutOuter[i])>8),0), changed: copy.reduce((n,x,i)=>n+Number(Math.abs(x-without[i])>8),0),
          banks:[-4,-3,-2,-1,1,2,3,4].map(box=>new Set(bands.filter((_,i)=>Math.abs(offsets[i]-box*v.width)<1e-6)).size),
          tipError:Math.max(...tips.map(Math.abs)),balls:v.balls.count,
          depth:v.bars.geometry.parameters.depth*Math.abs(v.bars.instanceMatrix.array[10]),physicalDepth:v.renderedDepth,
          width:v.sideBars.geometry.parameters.width,sourceWidth:v.bars.geometry.parameters.width,
          boxes:v.enclosure.count });
      }
    } finally { v.renderer.setRenderTarget(null); target.dispose(); }
    return results;
  });
  for (const result of results) {
    expect(result.banks).toEqual([24,24,24,24,24,24,24,24]); expect(result.balls).toBe(2);
    expect(result.boxes).toBe(1); expect(result.depth).toBeCloseTo(result.physicalDepth,6);
    expect(result.width).toBe(result.sourceWidth);
    expect(result.outerChanged,JSON.stringify(result)).toBeGreaterThan(16);
    expect(result.tipError).toBeLessThan(.00001); expect(result.changed,JSON.stringify(result)).toBeGreaterThan(100);
  }
});

test('center supports and neighboring bars fill the same physical depth', async ({ page }) => {
  await syntheticAudio(page); await page.goto(`${origin}/advanced/`); await startFrozen(page);
  await page.evaluate(() => window.sendBars(Array.from({length:24},(_,i)=>.15+.65*i/23)));
  await page.waitForTimeout(150);
  const result=await page.evaluate(()=>{
    const v=document.querySelector('#dancinglights').physics; v.draw(performance.now()); v.sideBars.update(v.layout);
    const source=v.bars.instanceMatrix.array, side=v.sideBars.mesh.instanceMatrix.array;
    return {depth:v.bars.geometry.parameters.depth*Math.abs(v.bars.instanceMatrix.array[10]),physicalDepth:v.renderedDepth,sideDepth:v.sideBars.geometry.parameters.depth*Math.abs(v.sideBars.mesh.instanceMatrix.array[10]),
      centers:Array.from({length:24},(_,i)=>source[i*16+14]),
      widths:[v.bars.geometry.parameters.width,v.sideBars.geometry.parameters.width],
      heightError:Math.max(...Array.from({length:v.sideBars.mesh.count},(_,i)=>Math.abs(Math.abs(side[i*16+5])-v.renderedHeight(v.sideBars.sourceBands[i])))),
      shifts:[...new Set(v.sideBars.offsets.slice(0,v.sideBars.mesh.count))],width:v.width,
      outerWidth:v.enclosure.instanceMatrix.array[0],outerCenter:v.enclosure.instanceMatrix.array[12],coatings:v.enclosure.count,
      bodyCount:v.current[v.layout[30]],physicalBalls:v.balls.count,sideCount:v.sideBars.mesh.count};
  });
  expect(result.depth).toBeCloseTo(result.physicalDepth,6); expect(result.sideDepth).toBe(result.depth);
  expect(result.centers.every(z=>z===0)).toBe(true); expect(result.widths[0]).toBe(result.widths[1]);
  expect(result.heightError).toBeLessThan(.000001);
  expect(result.shifts).toHaveLength(8);
  for (const [i, offset] of [-4,-3,-2,-1,1,2,3,4].entries()) expect(result.shifts[i]).toBeCloseTo(offset*result.width,6);
  expect(result.coatings).toBe(1);
  expect(result.outerWidth).toBeCloseTo(9*result.width,6);
  expect(result.outerCenter).toBeCloseTo(result.width/2,6);
  expect(result.bodyCount).toBe(2); expect(result.physicalBalls).toBe(2);
  expect(result.sideCount).toBe(24 * 2 * 8); // zero-area columns at the box edges do not draw
});

test('offscreen rendering stops while audio and physics keep running', async ({ page }) => {
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  await page.locator('.input-source').selectOption('generated');
  await page.locator('.review-start').click();
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','playing');
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#dancinglights').physics.sceneVisible)).toBe(true);
  await page.locator('footer').scrollIntoViewIfNeeded();
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#dancinglights').physics.sceneVisible)).toBe(false);
  const before=await page.evaluate(()=>{const v=document.querySelector('#dancinglights').physics;return {frames:v.metrics.frames,tick:v.current[2]};});
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#dancinglights').physics.current[2])).toBeGreaterThan(before.tick+20);
  expect(await page.evaluate(()=>document.querySelector('#dancinglights').physics.metrics.frames)).toBe(before.frames);
  await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','playing');
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#dancinglights').physics.metrics.frames)).toBeGreaterThan(before.frames);
});

test('digital tempo is visible with Listening off and hides on pause and natural end', async ({ page }, info) => {
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  await page.evaluate(() => {
    window.digitalTempoEvents = [];
    document.querySelector('.audio-card').addEventListener('audio-session', ({ detail }) => {
      window.digitalTempoEvents.push({ at: performance.now(), state: detail.state, reason: detail.reason });
    });
  });
  try {
    await page.locator('.input-source').selectOption('generated');
    await page.locator('.tone-repeat').check(); await page.locator('.tone-audible').uncheck();
    await page.locator('.review-start').click();
    await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','playing');
    await expect(page.locator('.listening-toggle')).not.toBeChecked();
    await expect(page.locator('.tempo-readout')).toBeVisible();
    await page.locator('.tone-pause').click();
    await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','paused');
    await expect(page.locator('.tempo-readout')).toBeHidden();
    await page.locator('.tone-pause').click();
    await expect(page.locator('.tempo-readout')).toBeVisible();
    await page.locator('.tone-repeat').uncheck();
    await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state','ended',{timeout:15000});
    await expect(page.locator('.tempo-readout')).toBeHidden(); await expect(page.locator('.tempo-readout')).toHaveText('');
  } catch (error) {
    await info.attach('digital-tempo-events.json', {
      body: JSON.stringify(await page.evaluate(() => window.digitalTempoEvents)), contentType: 'application/json',
    });
    throw error;
  }
});


test('full-size background bands show lit faces and physical depth at oblique angles', async ({ page }, info) => {
  await syntheticAudio(page); await page.goto(`${origin}/advanced/`); await startFrozen(page);
  await page.evaluate(() => { const v = document.querySelector('#dancinglights').physics; v.settings.cameraMotion = false; window.sendBars(Array(24).fill(.8)); });
  await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.input[0])).toBeCloseTo(.8, 5);
  await page.waitForTimeout(150);
  const results = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    const target = new THREE.WebGLRenderTarget(900, 500), pixels = new Uint8Array(900 * 500 * 4), results = [];
    v.balls.visible = false;
    try {
      for (const angle of [-40, 40]) {
        v.setCamera(angle); v.draw(performance.now());
        const camera = v.camera.clone();
        // Fit all nine boxes for the all-band pixel check. The normal camera
        // deliberately frames the physical center; neighbors enter on rotation.
        const center = new THREE.Vector3(v.width / 2, v.visibleHeight / 2, 0);
        camera.position.sub(center).multiplyScalar(9).add(center);
        camera.lookAt(center); camera.updateMatrixWorld();
        v.sideBars.update(v.layout, camera, v.renderedDepth);
        v.renderer.setRenderTarget(target); v.renderer.render(v.scene, camera);
        v.renderer.readRenderTargetPixels(target, 0, 0, 900, 500, pixels);
        const fills = [];
        for (let i = 0; i < v.sideBars.mesh.count; i++) {
          const matrix = new THREE.Matrix4().fromArray(v.sideBars.mesh.instanceMatrix.array, i * 16);
          const point = new THREE.Vector3().setFromMatrixPosition(matrix);
          point.z = v.config[5] / 2; point.project(camera);
          const x = Math.floor((point.x + 1) * 450), y = Math.floor((point.y + 1) * 250);
          let brightness = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const offset = ((y + dy) * 900 + x + dx) * 4;
            brightness = Math.max(brightness, ...pixels.slice(offset, offset + 3));
          }
          fills.push(brightness);
        }
        const source = new THREE.Vector3(v.width / 2, v.renderedHeight(12), v.config[5] / 2);
        const depths = [0, -.5, -1].map(z => source.clone().add(new THREE.Vector3(0, 0, z * v.renderedDepth)).project(v.camera).toArray());
        results.push({ angle, fills, depths, physicalBalls: v.balls.count, triangles: v.bars.geometry.index.count / 3 });
      }
    } finally { v.balls.visible = true; v.renderer.setRenderTarget(null); target.dispose(); }
    return results;
  });
  for (const result of results) {
    expect(result.fills.length).toBeGreaterThanOrEqual(192);
    for (const brightness of result.fills) expect(brightness, JSON.stringify(result)).toBeGreaterThan(70);
    expect(result.physicalBalls).toBe(2); expect(result.triangles).toBe(24);
    expect(Math.abs(result.depths[0][0] - result.depths[1][0])).toBeGreaterThan(.01);
    expect(Math.abs(result.depths[1][0] - result.depths[2][0])).toBeGreaterThan(.01);
  }
  await info.attach('visible-background-fills.json', { body: JSON.stringify(results), contentType: 'application/json' });
});

test('all bars share the balls interpolation time during physical travel', async ({ page }, info) => {
  await syntheticAudio(page); await page.goto(`${origin}/advanced/`); await startFrozen(page);
  await page.evaluate(() => window.sendBars(Array.from({ length: 24 }, (_, i) => .1 + .7 * i / 23)));
  const errors = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics, errors = [];
    for (let frame = 0; frame < 12; frame++) {
      await new Promise(resolve => requestAnimationFrame(resolve)); v.draw(performance.now());
      errors.push(Math.max(...Array.from({ length: 24 }, (_, i) => {
        const offset = v.layout[9] + i, previous = (v.previous ?? v.current)[offset];
        const expected = previous * (1 - v.renderAlpha) + v.current[offset] * v.renderAlpha;
        return Math.abs(v.renderedHeight(i) - expected);
      })));
    }
    return errors;
  });
  expect(Math.max(...errors)).toBeLessThan(.000001);
  await info.attach('all-band-render-travel.json', { body: JSON.stringify(errors), contentType: 'application/json' });
});

for (const path of ['/', '/advanced/']) {
  test(`active tempo stays beside FPS in normal and expanded views on ${path}`, async ({ page }) => {
    test.setTimeout(60000);
    await syntheticAudio(page); await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(origin + path); await physicsReady(page); await normalView(page); await startFrozen(page);
    await page.evaluate(() => document.querySelector('.audio-card').dispatchEvent(new CustomEvent('audio-tempo', {
      detail: { bpm: 132, confidence: .9, accentSequence: 0 },
    })));
    const tempo = page.locator('.tempo-readout'), fps = page.locator('.frame-rate');
    await expect.poll(() => page.evaluate(() => {
      const nodes = document.querySelectorAll('.tempo-readout'), node = nodes[0];
      return { text: node.textContent, count: nodes.length, live: node.getAttribute('aria-live'),
        besideFPS: node.parentElement === document.querySelector('.frame-rate').parentElement };
    })).toEqual({ text: '132 BPM', count: 1, live: 'off', besideFPS: true });
    await fps.scrollIntoViewIfNeeded();
    await expect(tempo).toBeInViewport({ ratio: 1 });
    for (const viewport of [{ width: 390, height: 664 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(viewport);
      await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
      // Expanded controls appear before native fullscreen entry finishes.
      // Wait for that transition before measuring the first scroll.
      await page.waitForFunction(() => {
        const card = document.querySelector('.audio-card');
        return card.hasAttribute('data-expanded') && (!document.fullscreenEnabled || document.fullscreenElement === card.closest('.visualizer-screen'));
      });
      await expect(tempo).toHaveText('132 BPM');
      // This loop owns a closed dialog. Keep native activation and its
      // visibility check without probing the same known state twice.
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
      const visibility = await scrollingIntersections(page, ['.tempo-readout', '.frame-rate', '.camera-rotation']);
      expect(visibility).toEqual({ '.tempo-readout': 1, '.frame-rate': 1, '.camera-rotation': 1 });
      await page.getByRole('button', { name: 'Close settings', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).not.toBeVisible();
      await expect(page.locator('.fullscreen-button')).toBeInViewport({ ratio: 1 });
      await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Fullscreen', exact: true })).toBeVisible();
    }
    await page.locator('.listening-toggle').uncheck();
    await expect(tempo).toBeHidden(); await expect(tempo).toHaveText('');
  });
}

test('Home and expanded mode share a small rendered FPS readout', async ({ page }) => {
  await page.addInitScript(() => { MediaDevices.prototype.getUserMedia = async () => { throw new Error('Capture disabled for presentation check'); }; });
  await page.goto(origin); await physicsReady(page); await normalView(page);
  const fps = page.locator('.frame-rate');
  const readout = () => page.evaluate(() => {
    const nodes = document.querySelectorAll('.frame-rate'), node = nodes[0];
    return { count: nodes.length, text: node.textContent, live: node.getAttribute('aria-live'),
      small: parseFloat(getComputedStyle(node).fontSize) < parseFloat(getComputedStyle(node.parentElement).fontSize),
      parent: node.parentElement.className, diagnostics: document.querySelectorAll('.diagnostic-fps').length };
  });
  await fps.scrollIntoViewIfNeeded();
  await expect(fps).toBeInViewport({ ratio: 1 });
  await page.waitForFunction(() => /^\d+ FPS$/.test(document.querySelector('.frame-rate').textContent), null, { timeout: 5000 });
  const initial = await readout();
  expect(initial).toMatchObject({ count: 1, live: 'off', small: true });
  expect(initial.text).toMatch(/^\d+ FPS$/);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await page.waitForFunction(() => {
    const card = document.querySelector('.audio-card');
    return card.hasAttribute('data-expanded') && (!document.fullscreenEnabled || document.fullscreenElement === card.closest('.visualizer-screen'));
  });
  const expanded = await readout();
  expect(expanded.count).toBe(1); expect(expanded.text).toMatch(/^\d+ FPS$/);
  expect(Number(expanded.text.split(' ')[0])).toBeGreaterThan(0);
  for (const viewport of [{ width: 390, height: 664 }, { width: 568, height: 320 }]) {
    await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('.audio-card').hasAttribute('data-expanded') && !document.fullscreenElement);
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
    await page.waitForFunction(() => {
      const card = document.querySelector('.audio-card');
      return card.hasAttribute('data-expanded') && (!document.fullscreenEnabled || document.fullscreenElement === card.closest('.visualizer-screen'));
    });
    // This loop owns a closed dialog. Keep native activation and its
    // visibility check without probing the same known state twice.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
    expect(await scrollingIntersections(page, ['.frame-rate', '.camera-rotation'])).toEqual({ '.frame-rate': 1, '.camera-rotation': 1 });
    const state = await readout();
    expect(state.text).toMatch(/^\d+ FPS$/); expect(state.parent).toBe('camera-controls');
    await page.getByRole('button', { name: 'Close settings', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Exit fullscreen', exact: true })).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
  await fps.scrollIntoViewIfNeeded();
  await expect(fps).toBeVisible();
  expect(await readout()).toMatchObject({ count: 1, diagnostics: 0 });
});

for (const path of ['/', '/advanced/']) for (const angle of [-40, 40]) {
  test(`saved camera angle ${angle} resumes its inward sweep on ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(angle => localStorage.setItem('musical-lights-display-v1', JSON.stringify({
      version: 1, cameraAngle: angle, cameraMotion: true, mirrorCount: 1, depthMode: 'manual',
    })), angle);
    await page.goto(origin + path); await physicsReady(page); await normalView(page);
    await page.locator('#dancinglights').scrollIntoViewIfNeeded();
    const initial = await page.evaluate(() => {
      const v = document.querySelector('#dancinglights').physics;
      window.cameraWorld = { worker: v.worker, renderer: v.renderer };
      return { yaw: v.rotation, tick: v.current[2], base: v.cameraBase };
    });
    expect(initial.base).toBe(angle);
    await expect.poll(() => page.evaluate(angle => {
      const v = document.querySelector('#dancinglights').physics;
      return angle < 0 ? v.rotation - angle : angle - v.rotation;
    }, angle), { timeout: 5000 }).toBeGreaterThan(.2);
    // The camera and physics worker update independently. Wait for a new tick.
    await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.current[2])).toBeGreaterThan(initial.tick);
    const state = await page.evaluate(() => {
      const v = document.querySelector('#dancinglights').physics;
      return { yaw: v.rotation, tick: v.current[2], base: v.cameraBase,
        slider: Number(v.cameraControl.value), saved: JSON.parse(localStorage.getItem('musical-lights-display-v1')).cameraAngle,
        sameWorld: v.worker === cameraWorld.worker && v.renderer === cameraWorld.renderer };
    });
    expect(state.yaw).toBeGreaterThanOrEqual(-40); expect(state.yaw).toBeLessThanOrEqual(40);
    expect(state.tick).toBeGreaterThan(initial.tick); expect(state.sameWorld).toBe(true);
    expect(state.base).toBe(angle); expect(state.saved).toBe(angle);
    expect(Math.abs(state.yaw - state.slider)).toBeLessThan(1);
    await page.locator('.display-controls > summary').click();
    await page.locator('.camera-motion').uncheck();
    await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.rotation)).toBe(angle);
  });
}

test('camera sweep turns smoothly on the horizontal plane without attack shake', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(origin); await physicsReady(page);
  await openFullscreenSettings(page);
  const result = await page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    cancelAnimationFrame(v.request); v.request = null;
    document.activeElement?.blur(); v.cameraBase = 0; v.cameraAt = null; v.cameraTime = 0;
    const samples = [];
    for (let now = 0; now <= 48000; now += 250) {
      v.updateCamera(now);
      const before = v.rotation;
      v.card.dispatchEvent(new CustomEvent('audio-tempo', { detail: { bpm: 160, confidence: 1, accentSequence: now + 1 } }));
      v.updateCamera(now);
      samples.push({time:now,yaw:v.rotation,y:v.camera.position.y,attackDelta:v.rotation-before});
    }
    const nearTurn = samples.filter(s=>Math.abs(s.time-12000)<=250).map(s=>s.yaw);
    v.cameraBase = 35; v.cameraAt = null; v.cameraTime = 0;
    const bounded=[];
    for(let now=0;now<=48000;now+=1000){v.updateCamera(now);bounded.push(v.rotation);}
    v.cameraControl.focus(); v.updateCamera(49000);
    return {samples,nearTurn,bounded,manual:v.rotation,centerY:v.visibleHeight/2,
      outlines:v.scene.children.some(node=>node.isLineSegments)};
  });
  expect(result.outlines).toBe(false);
  expect(result.manual).toBe(35);
  expect(result.bounded[0]).toBeCloseTo(35,6); expect(result.bounded.at(-1)).toBeCloseTo(35,6);
  expect(Math.min(...result.bounded)).toBeCloseTo(20,6); expect(Math.max(...result.bounded)).toBeCloseTo(40,6);
  for(const sample of result.samples){expect(sample.y).toBeCloseTo(result.centerY,8);expect(sample.attackDelta).toBe(0);}
  for(const [start,end,direction] of [[0,12000,1],[12000,36000,-1],[36000,48000,1]]) {
    const span=result.samples.filter(s=>s.time>=start&&s.time<=end);
    for(let i=1;i<span.length;i++) expect(direction*(span[i].yaw-span[i-1].yaw)).toBeGreaterThan(0);
  }
  expect(result.nearTurn[1]).toBeCloseTo(10,6);
  expect(Math.max(...result.nearTurn)-Math.min(...result.nearTurn)).toBeLessThan(.1);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.reduced.matches)).toBe(true);
  expect(await page.evaluate(()=>{const v=document.querySelector('#dancinglights').physics;v.cameraControl.blur();v.cameraBase=12;v.updateCamera(50000);return v.rotation;})).toBe(12);
});

test('physical depth drawing reuses geometry and bounded GPU buffers', async ({ page }) => {
  await page.goto(`${origin}/advanced/`); await physicsReady(page);
  const evidence=await page.evaluate(()=>{
    const v=document.querySelector('#dancinglights').physics, gl=v.renderer.getContext(); v.draw(performance.now());
    const meshes=[v.balls,v.bars,v.sideBars.mesh,v.enclosure], geometries=meshes.map(mesh=>mesh.geometry), buffers=meshes.map(mesh=>mesh.instanceMatrix);
    const current=v.current, previous=v.previous; v.current=current.slice(); v.previous=(previous??current).slice();
    const original=gl.bufferSubData, originalDelete=gl.deleteBuffer, records=[]; let releases=0;
    gl.deleteBuffer=function(){releases++;return originalDelete.apply(this,arguments);};
    try {
      for(const depth of [.2,.48,2,.2]) {
        v.current[v.layout[17]+4]=depth;v.previous[v.layout[17]+4]=depth;
        const uploads=[], arrays=new Set(meshes.flatMap(mesh=>[mesh.instanceMatrix.array,mesh.instanceColor?.array]).filter(Boolean));
        gl.bufferSubData=function(target,offset,data,start=0,length){if(arrays.has(data))uploads.push({capacity:data.byteLength,actual:(length??data.length-start)*data.BYTES_PER_ELEMENT});return original.apply(this,arguments);};
        v.draw(performance.now());
        records.push({uploads,releases,retained:meshes.every((mesh,i)=>mesh.geometry===geometries[i]&&mesh.instanceMatrix===buffers[i]),
          geometries:v.renderer.info.memory.geometries,balls:v.balls.count,boxes:v.enclosure.count});
      }
    } finally {gl.bufferSubData=original;gl.deleteBuffer=originalDelete;v.current=current;v.previous=previous;}
    return records;
  });
  for(const record of evidence){
    expect(record.retained).toBe(true);expect(record.releases).toBe(0);expect(record.geometries).toBeLessThanOrEqual(6);
    expect(record.balls).toBe(2);expect(record.boxes).toBe(1);expect(record.uploads.length).toBeGreaterThanOrEqual(2);
    for(const upload of record.uploads){expect(upload.actual).toBeGreaterThan(0);expect(upload.actual).toBeLessThanOrEqual(upload.capacity);}
  }
});

test('WASD pans the website camera within the main box and preserves its audio world', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('musical-lights-display-v1', JSON.stringify({
    version: 1, cameraMotion: false, cameraAngle: 0, mirrorCount: 6, depthMode: 'manual',
  })));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + '/advanced/'); await physicsReady(page); await normalView(page);
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    document.activeElement?.blur();
    const v = document.querySelector('#dancinglights').physics;
    window.cameraWorld = { view: v, worker: v.worker, renderer: v.renderer };
  });
  for (const [key, axis, bound] of [['d', 'x', 1], ['a', 'x', 0], ['w', 'y', 1], ['s', 'y', 0]]) {
    await page.keyboard.down(key);
    await expect.poll(() => page.evaluate(axis => document.querySelector('#dancinglights').physics.cameraPan[axis], axis), { timeout: 7000 }).toBe(bound);
    await page.keyboard.up(key);
  }
  const state = await page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    return { x: v.camera.position.x, y: v.camera.position.y, width: v.width,
      height: v.visibleHeight, world: v.worker === cameraWorld.worker && v.renderer === cameraWorld.renderer,
      balls: v.balls.count, meters: document.querySelectorAll('#dancinglights [role="meter"]').length,
      audioSession: !!v.card.dataset.audioSession, keys: v.cameraPan.keys.size, reduced: v.reduced.matches };
  });
  expect(state.x).toBe(0); expect(state.y).toBe(0); expect(state.world).toBe(true);
  expect(state.balls).toBe(2); expect(state.meters).toBe(24); expect(state.keys).toBe(0);
  expect(state.audioSession).toBe(false); expect(state.reduced).toBe(true);
  await page.locator('.display-controls > summary').click();
  await page.getByRole('button', { name: 'Reset display', exact: true }).click();
  expect(await page.evaluate(() => { const p = document.querySelector('#dancinglights').physics.cameraPan; return [p.x, p.y]; })).toEqual([.5, .5]);
});

test('WASD leaves typing and shortcuts intact and clears on blur, hiding and route cleanup', async ({ page }) => {
  await page.goto(origin + '/advanced/'); await physicsReady(page); await normalView(page);
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'YouTube link' });
  await input.fill(''); await input.pressSequentially('wasd'); await expect(input).toHaveValue('wasd');
  expect(await page.evaluate(() => document.querySelector('#dancinglights').physics.cameraPan.keys.size)).toBe(0);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+a');
  expect(await page.evaluate(() => document.querySelector('#dancinglights').physics.cameraPan.keys.size)).toBe(0);
  await page.keyboard.down('d');
  await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.cameraPan.keys.size)).toBe(1);
  await input.focus();
  expect(await page.evaluate(() => document.querySelector('#dancinglights').physics.cameraPan.keys.size)).toBe(0);
  await page.keyboard.up('d'); await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.down('w');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect(await page.evaluate(() => document.querySelector('#dancinglights').physics.cameraPan.keys.size)).toBe(0);
  await page.keyboard.up('w'); await page.keyboard.down('a');
  await page.locator('footer').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.sceneVisible)).toBe(false);
  expect(await page.evaluate(() => document.querySelector('#dancinglights').physics.cameraPan.keys.size)).toBe(0);
  await page.keyboard.up('a'); await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await page.keyboard.down('s');
  await page.evaluate(() => { window.previousCameraView = document.querySelector('#dancinglights').physics; });
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.previousCameraView.closed)).toBe(true);
  expect(await page.evaluate(() => window.previousCameraView.cameraPan.keys.size)).toBe(0);
  await page.keyboard.up('s'); await page.keyboard.press('d');
  expect(await page.evaluate(() => window.previousCameraView.cameraPan.keys.size)).toBe(0);
});

test('flat source tops and narrow straight joins match independent visible heights', async ({ page }, info) => {
  await page.goto(origin + '/advanced/'); await physicsReady(page); await normal(page);
  const samples = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    v.updateScene(performance.now());
    const scene = new THREE.Scene(); scene.add(new THREE.AmbientLight(0xffffff, 1));
    const camera = new THREE.OrthographicCamera(-.028, .028, .4, -.4, .01, 10);
    camera.position.set(.6, .4, 2); camera.lookAt(.6, .4, 0); camera.updateMatrixWorld();
    const target = new THREE.WebGLRenderTarget(560, 800), pixels = new Uint8Array(560 * 800 * 4);
    const bar = v.bars, parent = bar.parent, count = bar.count;
    const matrix = new THREE.Matrix4().fromArray(bar.instanceMatrix.array, 0);
    const heights = bar.geometry.attributes.rampHeights, oldHeights = heights.array.slice(0, 3);
    const oldColor = bar.instanceColor.array.slice(0, 3), oldRoof = v.barRoof.value;
    try {
      // This one band has a 0.4 m flat top, with 0.2/0.8 m neighbours.
      // Its left and right half-joins end at 0.3/0.6 m. Read pixels at known
      // positions inside those joins and at three positions on the flat top.
      const object = new THREE.Object3D(); object.position.set(.6, .2, 0); object.scale.set(1, .4, .48); object.updateMatrix();
      v.barRoof.value = 1; bar.count = 1; bar.setMatrixAt(0, object.matrix); bar.instanceMatrix.needsUpdate = true;
      heights.array.set([.2, .4, .8]); heights.needsUpdate = true;
      bar.instanceColor.array.set([1, 1, 1]); bar.instanceColor.needsUpdate = true;
      scene.add(bar); v.renderer.setRenderTarget(target); v.renderer.render(scene, camera);
      v.renderer.readRenderTargetPixels(target, 0, 0, 560, 800, pixels);
      const brightness = (x, y) => { const i = (y * 560 + x) * 4; return pixels[i] + pixels[i + 1] + pixels[i + 2]; };
      const rows = [[35, .355], [85, .4], [280, .4], [475, .4], [525, .51]].map(([x, height]) => ({
        x, height, below: brightness(x, Math.round(height * 1000) - 8), above: brightness(x, Math.round(height * 1000) + 8),
      }));
      const cuts = [...new Set(Array.from(bar.geometry.attributes.position.array).filter((_, i) => i % 3 === 0).map(x => Number(x.toFixed(6))))].sort((a, b) => a - b);
      return { rows, cuts, triangles: bar.geometry.index.count / 3 };
    } finally {
      v.barRoof.value = oldRoof; parent.add(bar); bar.count = count; bar.setMatrixAt(0, matrix); bar.instanceMatrix.needsUpdate = true;
      heights.array.set(oldHeights); heights.needsUpdate = true;
      bar.instanceColor.array.set(oldColor); bar.instanceColor.needsUpdate = true;
      v.renderer.setRenderTarget(null); target.dispose();
    }
  });
  await info.attach('joined-top-pixels.json', { body: JSON.stringify(samples), contentType: 'application/json' });
  expect(samples.cuts).toEqual([-.025, -.024, .024, .025]); expect(samples.triangles).toBe(24);
  for (const sample of samples.rows) {
    expect(sample.below, JSON.stringify(sample)).toBeGreaterThan(60);
    expect(sample.above, JSON.stringify(sample)).toBe(0);
  }
});

for (const route of ['/', '/advanced/']) test(`shared camera sliders persist, synchronize WASD and reset on ${route}`, async ({ page }) => {
  // The persistence checks initialize WebGL on three page loads.
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + route); await normal(page);
  // Mobile starts expanded. Finish that intentional layout transition before
  // asserting that camera edits themselves preserve physical dimensions.
  await expect.poll(() => page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics, box = v.layer.getBoundingClientRect();
    return !v.resizePending && v.canvasWidth === box.width && v.canvasHeight === box.height;
  })).toBe(true);
  await page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    window.sliderIdentity = { worker: v.worker, renderer: v.renderer, inputHeight: v.input[32], balls: v.balls, zoom: document.querySelector('.camera-zoom') };
    window.cameraBroadcasts = 0; v.card.addEventListener('display-settings', () => window.cameraBroadcasts++);
  });
  await page.locator('.camera-zoom').fill('35');
  await page.getByRole('button', { name: 'Increase Zoom', exact: true }).click();
  await expect(page.locator('.camera-zoom')).toHaveValue('36');
  await page.getByRole('button', { name: 'Edit Zoom', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Zoom value', exact: true }).fill('25');
  await page.getByRole('spinbutton', { name: 'Zoom value', exact: true }).press('Enter');
  await page.locator('.camera-x').fill('20'); await page.locator('.camera-y').fill('70');
  await expect(page.getByRole('button', { name: 'Edit Horizontal position', exact: true })).toHaveText('20%');
  await page.evaluate(() => document.activeElement?.blur());
  await page.locator('#dancinglights').scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => document.querySelector('#dancinglights').physics.sceneVisible)).toBe(true);
  await page.keyboard.down('d');
  await expect.poll(() => page.evaluate(() => document.querySelector('.audio-card').preferences.cameraX)).toBeGreaterThan(25);
  await page.keyboard.up('d');
  const manual = await page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics, p = v.card.preferences;
    return { zoom: p.cameraZoom, x: p.cameraX, y: p.cameraY,
      saved: JSON.parse(localStorage.getItem('musical-lights-display-v1')).cameraX,
      readout: document.querySelector('.camera-x').closest('.slider-control').querySelector('.slider-value').textContent,
      stable: v.worker === sliderIdentity.worker && v.renderer === sliderIdentity.renderer && v.balls === sliderIdentity.balls && v.input[32] === sliderIdentity.inputHeight,
      inputHeightBefore: sliderIdentity.inputHeight, inputHeightAfter: v.input[32],
      broadcasts: cameraBroadcasts, angle: v.rotation, listening: v.card.dataset.audioSession ?? null };
  });
  expect(manual.zoom).toBe(25); expect(manual.y).toBe(70); expect(manual.saved).toBe(manual.x);
  expect(manual.readout).toBe(`${Number(manual.x.toFixed(1))}%`);
  expect(manual.stable, JSON.stringify(manual)).toBe(true); expect(manual.broadcasts).toBe(0); expect(manual.angle).toBe(0); expect(manual.listening).toBe(null);
  await page.reload(); await normal(page);
  expect(await page.evaluate(() => { const p = document.querySelector('.audio-card').preferences; return [p.cameraZoom, p.cameraX, p.cameraY]; })).toEqual([25, manual.x, 70]);
  // Client routing restores the same stored manual camera parameters.
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await page.goto(origin + (route === '/' ? '/advanced/' : '/')); await normal(page);
  expect(await page.evaluate(() => document.querySelector('.audio-card').preferences.cameraX)).toBe(manual.x);
  await page.locator('.display-controls > summary').click(); await page.getByRole('button', { name: 'Reset display', exact: true }).click();
  expect(await page.evaluate(() => { const v = document.querySelector('#dancinglights').physics; return v.cameraParameters.values; })).toEqual({ cameraAngle: 0, cameraZoom: 100, cameraX: 50, cameraY: 50 });
  await expect(page.locator('.camera-zoom')).toHaveValue('100'); await expect(page.locator('.camera-x')).toHaveValue('50'); await expect(page.locator('.camera-y')).toHaveValue('50');
});

test('meter hit regions follow camera and seam changes without updating hidden copies', async ({ page }) => {
  await page.goto(origin + '/advanced/'); await normal(page);
  const result = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    v.pause();
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    const point = new THREE.Vector3(), project = v.pointerPoint.project;
    const observer = new MutationObserver(() => {});
    for (const copy of v.copies) observer.observe(copy, { attributes: true, attributeFilter: ['style'] });
    let projects = 0, maxProjects = 0, maxCopyWrites = 0, maxError = 0;
    v.pointerPoint.project = function(camera) { projects++; return project.call(this, camera); };
    try {
      for (const depth of [.2, 2]) for (const angle of [-30, 0, 30]) for (const phase of [0, .25, 1.25, 23.75, 0]) {
        v.config[5] = depth; v.setCamera(angle); v.meterPhase = NaN;
        projects = 0; observer.takeRecords(); v.positionMeters(phase);
        maxProjects = Math.max(maxProjects, projects);
        maxCopyWrites = Math.max(maxCopyWrites, observer.takeRecords().length);
        const height = v.current[v.layout[17]], pitch = v.layout[3], count = v.meters.length;
        const projected = column => (point.set(column * pitch, height / 2, depth / 2).project(v.camera).x + 1) * 50;
        for (let i = 0; i < count; i++) {
          const column = (i + phase) % count, left = projected(column), right = projected(Math.min(count, column + 1));
          const width = Math.max(0, projected(Math.max(0, column + 1 - count)) - projected(0));
          maxError = Math.max(maxError, Math.abs(parseFloat(v.groups[i].style.left) - left),
            Math.abs(parseFloat(v.groups[i].style.width) - Math.max(0, right - left)),
            Math.abs(parseFloat(v.copies[i].style.width) - width));
          if (width > 0) maxError = Math.max(maxError, Math.abs(parseFloat(v.copies[i].style.left) - projected(0)));
        }
      }
      observer.takeRecords(); v.positionMeters(0);
      return { maxError, maxProjects, maxCopyWrites, stationaryCopyWrites: observer.takeRecords().length,
        accessibleMeters: v.graph.querySelectorAll('[role="meter"]').length };
    } finally { v.pointerPoint.project = project; observer.disconnect(); }
  });
  expect(result.maxError, JSON.stringify(result)).toBeLessThan(.001);
  expect(result.maxProjects).toBeLessThanOrEqual(53);
  expect(result.maxCopyWrites).toBeLessThanOrEqual(3);
  expect(result.stationaryCopyWrites).toBe(0);
  expect(result.accessibleMeters).toBe(24);
});

test('zoomed-out production projection visibly includes three banks and aligns meter hit regions', async ({ page }, info) => {
  await syntheticAudio(page); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + '/advanced/'); await normal(page); await startFrozen(page);
  await page.locator('.camera-zoom').fill('25');
  await page.evaluate(() => window.sendBars(Array(24).fill(.4), 1));
  // Wait for the worker to reach the requested height. This pixel check renders
  // its own frame, so software GPU scheduling does not control fixture readiness.
  await expect.poll(() => page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    return v.current[v.layout[9]] / v.current[v.layout[17] + 1];
  })).toBeGreaterThan(.39);
  const evidence = await page.evaluate(async () => {
    const v = document.querySelector('#dancinglights').physics;
    const base = document.querySelector('meta[name="musical-lights-assets"]').content;
    const THREE = await import(new URL(`${base}physics/three.module.js`, document.baseURI));
    const size = 480, target = new THREE.WebGLRenderTarget(size, size), pixels = new Uint8Array(size * size * 4);
    try {
      v.setCamera(0); v.updateScene(Math.max(performance.now(), v.received + 1000 / v.layout[1]));
      const heightRatio = v.renderedHeight(0) / v.current[v.layout[17] + 1];
      v.renderer.setRenderTarget(target); v.render(); v.renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
      const banks = [-1, 0, 1].map(bank => {
        const point = new THREE.Vector3(v.width * (.52 + bank), v.renderedHeight(12) * .3, v.renderedDepth / 2).project(v.camera);
        const x = Math.floor((point.x + 1) * size / 2), y = Math.floor((point.y + 1) * size / 2);
        const i = (y * size + x) * 4;
        return { bank, x, y, rgb: Array.from(pixels.slice(i, i + 3)) };
      });
      const phase = v.renderedPhase ?? 0, pitch = v.layout[3], band = 12;
      const front = new THREE.Vector3(((band + phase) % 24) * pitch, v.current[v.layout[17]] / 2, v.config[5] / 2).project(v.camera);
      const left = parseFloat(v.groups[band].style.left);
      // The inverse pointer ray must land on the same source at z=0.
      const world = new THREE.Vector3(v.width * .52, v.visibleHeight * .5, 0), projected = world.clone().project(v.camera);
      v.pointer((projected.x + 1) / 2, (1 - projected.y) / 2, true);
      return { banks, heightRatio, meterError: Math.abs(left - (front.x + 1) * 50), pointerError: Math.hypot(v.input[28] - world.x, v.input[29] - world.y), zoom: v.cameraParameters.get('cameraZoom') };
    } finally { v.renderer.setRenderTarget(null); target.dispose(); }
  });
  expect(evidence.heightRatio).toBeGreaterThan(.39);
  for (const bank of evidence.banks) {
    expect(bank.x, JSON.stringify(bank)).toBeGreaterThan(0); expect(bank.x).toBeLessThan(480);
    expect(bank.y).toBeGreaterThan(0); expect(bank.y).toBeLessThan(480);
    expect(Math.max(...bank.rgb), JSON.stringify(bank)).toBeGreaterThan(100);
  }
  expect(evidence.meterError).toBeLessThan(.001); expect(evidence.pointerError).toBeLessThan(.0001);
  await info.attach('three-bank-pixels.json', { body: JSON.stringify(evidence), contentType: 'application/json' });
  await page.locator('#dancinglights').screenshot({ path: info.outputPath('three-banks.png') });
});


test('camera setters invalidate active measurements and zoom survives sweep, resizing and depth changes', async ({ page }) => {
  await page.goto(origin + '/advanced/'); await normal(page);
  const invalidations = await page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics, p = v.card.presentation;
    const saved = { ...p.cameraParameters.values }, result = [];
    try {
      v.report.active = true;
      for (const [id, value] of [['cameraZoom', 30], ['cameraX', 20], ['cameraY', 80]]) {
        v.report.invalid = []; p.setCameraParameter(id, value, false);
        result.push([...v.report.invalid]);
      }
      // Keep invalid public setter calls side-effect free.
      const before = JSON.stringify(p.cameraParameters.values);
      result.push([p.setCameraParameter('cameraZoom', Infinity), p.setCameraParameter('cameraX', -1), before === JSON.stringify(p.cameraParameters.values)]);
    } finally {
      v.report.active = false; v.report.invalid = [];
      for (const [id, value] of Object.entries(saved)) p.setCameraParameter(id, value, false);
    }
    return result;
  });
  expect(invalidations.slice(0, 3)).toEqual(Array(3).fill(['Camera changed during test']));
  expect(invalidations[3]).toEqual([false, false, true]);
  await page.locator('.camera-zoom').fill('30');
  const evidence = await page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    const manual = { ...v.cameraParameters.values };
    v.updateCamera(performance.now()); v.updateCamera(performance.now() + 6000);
    return { angle: v.rotation, manual, after: { ...v.cameraParameters.values }, zoom: v.card.preferences.cameraZoom };
  });
  expect(evidence.after).toEqual(evidence.manual); expect(evidence.zoom).toBe(30);
  expect(Math.abs(evidence.angle)).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.depth-slider').fill('200');
  await page.setViewportSize({ width: 568, height: 320 });
  await openFullscreenSettings(page);
  await expect(page.locator('.camera-zoom')).toHaveValue('30');
  await closeFullscreenSettings(page);
  await expect.poll(() => page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics;
    return { zoom: v.cameraParameters.get('cameraZoom'), stopped: v.rotation === v.cameraBase, finite: v.camera.projectionMatrix.elements.every(Number.isFinite) };
  })).toEqual({ zoom: 30, stopped: true, finite: true });
});

test('active microphone PCM reaches the BPM counter, rejects stale packets and reacquires after Stop', async ({ page }, info) => {
  test.setTimeout(100000);
  await tempoMicrophone(page);
  await page.goto(`${origin}/advanced/`); await physicsReady(page); await normal(page);
  await page.evaluate(() => {
    window.tempoDelivery = { count: 0, mismatch: 0, values: [] };
    document.querySelector('.audio-card').addEventListener('audio-tempo', ({ detail }) => {
      const packet = tempoCapture.last;
      tempoDelivery.count++;
      if (detail.bpm !== packet.tempo || detail.confidence !== packet.tempoConfidence) tempoDelivery.mismatch++;
      if (!tempoDelivery.values.length || Math.abs(detail.bpm - tempoDelivery.values.at(-1)) >= 1) tempoDelivery.values.push(detail.bpm);
    });
  });
  const readout = page.locator('.tempo-readout');
  const listening = page.locator('.listening-toggle');
  await expect(readout).toHaveAttribute('aria-live', 'off');
  await expect(readout).toBeHidden();
  try {
    await listening.check();
    await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state', 'playing');
    await expect(readout).toBeVisible();
    expect(await page.evaluate(() => syntheticMicrophoneWorkletLoads)).toBe(1);
    await expect.poll(() => page.evaluate(() => tempoCapture.last?.tempo ?? 0), { timeout: 18000 }).toBeGreaterThan(90);
    await expect.poll(async () => parseInt(await readout.textContent()), { timeout: 3000 }).toBeGreaterThan(85);
    const first = await readout.textContent();
    await page.evaluate(() => tempoCapture.advance());
    await expect.poll(() => page.evaluate(() => tempoCapture.last?.tempo ?? 0), { timeout: 45000 }).toBeGreaterThan(140);
    await expect.poll(async () => parseInt(await readout.textContent()), { timeout: 3000 }).toBeGreaterThan(135);
    expect(await readout.textContent()).not.toBe(first);
    expect(await page.evaluate(() => tempoDelivery.mismatch)).toBe(0);
    expect(await page.evaluate(() => tempoDelivery.values.length)).toBeGreaterThan(20);
    await expect(page.getByRole('alert')).toBeEmpty();
    await page.evaluate(() => { tempoCapture.retired = structuredClone(tempoCapture.last); });
    await listening.uncheck();
    await expect(readout).toBeHidden(); await expect(readout).toHaveText('');
    expect(await page.evaluate(() => [tempoCapture.contexts[0].state, tempoCapture.tracks[0].readyState])).toEqual(['closed', 'ended']);
    await listening.check();
    await expect(page.locator('.audio-card')).toHaveAttribute('data-audio-state', 'playing');
    await expect.poll(() => page.evaluate(() => tempoCapture.last?.sessionId !== tempoCapture.retired.sessionId)).toBe(true);
    expect(await page.evaluate(() => syntheticMicrophoneWorkletLoads)).toBe(2);
    // Deliver at the production port boundary. No DOM tempo events are injected.
    const stale = await page.evaluate(() => {
      const before = tempoDelivery.count, packet = { ...tempoCapture.retired, tempo: 199, tempoConfidence: 1 };
      tempoCapture.nodes[0].port.dispatchEvent(new MessageEvent('message', { data: packet }));
      tempoCapture.nodes.at(-1).port.dispatchEvent(new MessageEvent('message', { data: packet }));
      return { before, after: tempoDelivery.count, bpm: document.querySelector('#dancinglights').physics.tempo };
    });
    expect(stale.after).toBe(stale.before); expect(stale.bpm).toBeLessThan(90);
    // The capture observer also sees the rejected 199 BPM packet. Reacquisition
    // must come from the active session before starting the display deadline.
    await expect.poll(() => page.evaluate(() => {
      const packet = tempoCapture.last;
      return String(packet?.sessionId) === document.querySelector('.audio-card').dataset.audioSession ? packet.tempo : 0;
    }), { timeout: 18000 }).toBeGreaterThan(90);
    await expect.poll(async () => parseInt(await readout.textContent()), { timeout: 3000 }).toBeGreaterThan(85);
    await listening.uncheck(); await expect(readout).toBeHidden(); await expect(readout).toHaveText('');
  } finally {
    await info.attach('tempo-delivery.json', { body: JSON.stringify(await page.evaluate(() => ({
      ...tempoDelivery, packets: tempoCapture.packets, sessions: tempoCapture.nodes.length, continuity: tempoCapture.last?.continuity,
    }))), contentType: 'application/json' });
  }
});


test('scrolling background updates reuse attributes and preserve all copied data without temporary views', async ({ page }) => {
  await page.goto(origin + '/advanced/'); await physicsReady(page); await normal(page);
  const samples = await page.evaluate(() => {
    const v = document.querySelector('#dancinglights').physics, side = v.sideBars;
    const current = v.current, previous = v.previous;
    v.current = current.slice(); v.previous = (previous ?? current).slice();
    const arrays = [side.mesh.instanceMatrix.array, side.mesh.instanceColor.array, side.geometry.attributes.rampHeights.array];
    const results = [];
    try {
      for (const phase of [.001, .5, 23.999]) {
        v.current[v.layout[20]] = v.previous[v.layout[20]] = phase;
        v.updateScene(performance.now());
        const source = [v.bars.instanceMatrix.array, v.bars.instanceColor.array, v.bars.geometry.attributes.rampHeights.array];
        const descriptors = source.map(array => Object.getOwnPropertyDescriptor(array, 'subarray'));
        let temporaryViews = 0;
        try {
          for (const array of source) Object.defineProperty(array, 'subarray', { configurable: true,
            value(...args) { temporaryViews++; return Float32Array.prototype.subarray.apply(this, args); } });
          side.update(v.layout);
        } finally {
          source.forEach((array, i) => { if (descriptors[i]) Object.defineProperty(array, 'subarray', descriptors[i]); else delete array.subarray; });
        }
        let matched = 0;
        for (let n = 0; n < side.mesh.count; n++) {
          let index;
          const offset = Math.round(side.offsets[n] / v.layout[2]) * v.layout[2];
          for (let i = 0; i < v.bars.count; i++) {
            let matches = true;
            for (let component = 0; component < 16; component++) {
              const expected = component === 12 ? Math.fround(source[0][i * 16 + component] + offset) : source[0][i * 16 + component];
              if (arrays[0][n * 16 + component] !== expected) { matches = false; break; }
            }
            if (matches) { index = i; break; }
          }
          if (index === undefined) continue;
          if ([0, 1, 2].every(component => arrays[1][n * 3 + component] === source[1][index * 3 + component]
            && arrays[2][n * 3 + component] === source[2][index * 3 + component])
            && side.sourceBands[n] === index % v.layout[0]) matched++;
        }
        results.push({ phase, temporaryViews, matched, count: side.mesh.count,
          reused: arrays[0] === side.mesh.instanceMatrix.array && arrays[1] === side.mesh.instanceColor.array
            && arrays[2] === side.geometry.attributes.rampHeights.array });
      }
    } finally { v.current = current; v.previous = previous; }
    return results;
  });
  for (const sample of samples) {
    expect(sample.count).toBeGreaterThan(0); expect(sample.matched, JSON.stringify(sample)).toBe(sample.count);
    expect(sample.reused).toBe(true); expect(sample.temporaryViews).toBe(0);
  }
});
