import { test, expect } from '@playwright/test';
import { meterPoint, watchReadoutExpiry } from '../meter-input.mjs';

test.use({ hasTouch: true });

test.beforeEach(async ({ page }) => {
  await page.goto('http://127.0.0.1:8101');
  // Scrolling and camera motion have separate checks. Keep keyboard sample
  // positions fixed while testing focus and readout ownership.
  await page.getByRole('checkbox', { name: 'Scroll lights' }).uncheck();
  await page.locator('.display-controls > summary').click();
  await page.locator('.camera-motion').uncheck();
  await page.locator('.display-controls > summary').click();
  // Focusing the scene scrolls it into view. Keep the setup click's mouse
  // outside it so a real hover cannot replace the keyboard readout on blur.
  // Mouse and touch ownership are exercised explicitly below.
  await page.mouse.move(0, 0);
});

function sampleState(index) {
  if (index === 'record-keys') {
    window.keyboardSamples = [];
    document.addEventListener('keyup', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const selected = [...document.querySelectorAll('.meter')].indexOf(document.activeElement);
      window.keyboardSamples.push(sampleState(selected));
    });
    return;
  }
  const meters = [...document.querySelectorAll('.meter')], meter = meters[index];
  return { focused: meters.indexOf(document.activeElement),
    tabStops: meters.flatMap((node, i) => node.getAttribute('tabindex') === '0' ? [i] : []),
    negativeTabStops: meters.filter(node => node.getAttribute('tabindex') === '-1').length,
    labelMatches: document.querySelector('#frequency-readout').textContent.trim() === meter.getAttribute('aria-label'),
    describedBy: meter.getAttribute('aria-describedby') };
}
function expectedSample(index) { return { focused: index, tabStops: [index], negativeTabStops: 23,
  labelMatches: true, describedBy: 'frequency-readout' }; }
async function expectSample(page, index) {
  await expect.poll(() => page.evaluate(sampleState, index)).toEqual(expectedSample(index));
}

test('spectrum has one Tab stop, direct exits, and remembers the last focused sample', async ({ page }) => {
  const fullscreen = page.getByRole('button', { name: 'Fullscreen', exact: true });
  // The step button is the first camera control in native Tab order.
  const camera = page.getByRole('button', { name: 'Decrease Camera angle (degrees)', exact: true });
  await expect(page.getByRole('meter')).toHaveCount(24);
  await expect(page.locator('.bark-group[role="group"]')).toHaveCount(24);
  await expect(page.locator('.meter[tabindex="0"]')).toHaveCount(1);
  await fullscreen.focus();
  await page.keyboard.press('Tab');
  await expectSample(page, 0);
  await expect(page.getByRole('tooltip')).toHaveText('≈ 0–100 Hz');
  await page.keyboard.press('Tab');
  await expect(camera).toBeFocused();
  await expect(page.getByRole('tooltip')).toBeHidden();
  await page.keyboard.press('Shift+Tab');
  await expectSample(page, 0);
  await page.keyboard.press('Shift+Tab');
  await expect(fullscreen).toBeFocused();
  await page.keyboard.press('Tab');
  await expectSample(page, 0);

  // Focus from outside keyboard navigation must update the sole Tab stop too.
  await page.getByRole('meter').nth(13).focus();
  await expectSample(page, 13);
  await expect(page.getByRole('tooltip')).toHaveText('≈ 2000–2320 Hz');
  await page.keyboard.press('Tab');
  await expect(camera).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expectSample(page, 13);
  await page.keyboard.press('Shift+Tab');
  await expect(fullscreen).toBeFocused();
  await page.keyboard.press('Tab');
  await expectSample(page, 13);
});

test('arrows reach every sample across group boundaries and Home/End clamp at endpoints', async ({ page }) => {
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).focus();
  await page.keyboard.press('Tab');
  // Capture each native key's resulting state inside the page. This preserves
  // every intermediate assertion without a second protocol round trip per key.
  await page.evaluate(sampleState, 'record-keys');
  const steps = [['ArrowLeft', 0], ['Home', 0],
    ...Array.from({ length: 23 }, (_, i) => ['ArrowRight', i + 1]),
    ['ArrowRight', 23], ['End', 23],
    ...Array.from({ length: 23 }, (_, i) => ['ArrowLeft', 22 - i]),
    ['End', 23], ['Home', 0]];
  for (const [n, [key]] of steps.entries()) {
    await page.keyboard.press(key);
    if (n === 24) await expect(page.getByRole('tooltip')).toHaveText('≈ 12000–15500 Hz');
  }
  expect(await page.evaluate(() => window.keyboardSamples)).toEqual(steps.map(([, index]) => expectedSample(index)));
});

test('modified keys and vertical arrows preserve selection and remain available to the browser', async ({ page }) => {
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).focus();
  await page.keyboard.press('Tab');
  await page.getByRole('meter').nth(13).focus();
  await expectSample(page, 13);
  // Modified keys and vertical arrows remain available to the browser and AT.
  await page.evaluate(() => {
    window.spectrumKeys = [];
    document.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      window.spectrumKeys.push(event.defaultPrevented);
      // Observe the app first, then prevent native history shortcuts from
      // leaving the page before the next modifier combination can be checked.
      event.preventDefault();
    });
  });
  for (const modifier of ['Shift', 'Alt', 'Control', 'Meta']) {
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
      await page.keyboard.press(`${modifier}+${key}`);
      await expectSample(page, 13);
    }
  }
  for (const key of ['ArrowUp', 'ArrowDown']) {
    await page.keyboard.press(key);
    await expectSample(page, 13);
  }
  expect(await page.evaluate(() => window.spectrumKeys)).toEqual(Array(18).fill(false));
});

for (const colorScheme of ['light', 'dark']) {
  test(`keyboard focus stays visible above spheres in ${colorScheme} mode`, async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme });
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.getByRole('button', { name: 'Fullscreen', exact: true }).focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('End');
      await expectSample(page, 23);
      const meter = page.getByRole('meter').last();
      await expect(meter).toBeInViewport({ ratio: 1 });
      await expect(meter).toHaveCSS('outline-style', 'solid');
      await expect(meter).toHaveCSS('outline-width', '3px');
      await expect(meter).toHaveCSS('outline-offset', '4px');
      const layers = await page.evaluate(() => ({
        focus: Number(getComputedStyle(document.activeElement).zIndex),
        spheres: Number(getComputedStyle(document.querySelector('.balloon-layer')).zIndex),
        group: getComputedStyle(document.activeElement.parentElement).zIndex,
        otherOutlines: [...document.querySelectorAll('.meter:not(:focus-visible)')]
          .map(node => getComputedStyle(node).outlineStyle),
      }));
      expect(layers.focus).toBeGreaterThan(layers.spheres);
      expect(layers.group).toBe('auto');
      expect(layers.otherOutlines).toEqual(Array(23).fill('none'));
      // Include a sample through the spheres in the visual evidence too.
      await page.getByRole('meter').nth(13).focus();
      await page.screenshot({ path: testInfo.outputPath(`focus-${colorScheme}-${width}.png`), fullPage: true });
    }
  });
}

test('mouse and touch readouts do not replace keyboard selection and touch cleanup cancels expiry', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).focus();
  await page.keyboard.press('Tab');
  await page.getByRole('meter').nth(13).focus();
  await page.keyboard.press('Tab');
  const hover = await meterPoint(page, page.getByRole('meter').nth(20));
  await page.mouse.move(hover.x, hover.y);
  await expect(page.getByRole('tooltip')).toHaveText(hover.label);
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip')).toBeHidden();
  await page.keyboard.press('Shift+Tab');
  await expectSample(page, 13);
  await page.keyboard.press('Tab');

  const touch = await meterPoint(page, page.getByRole('meter').nth(20));
  // Measure from the native tap, not from later automation round trips. Slow
  // hosts can consume the readout deadline before a protocol-side sleep starts.
  await page.evaluate(() => {
    window.readoutTiming = new Promise(resolve => document.addEventListener('pointerup', () => {
      const start = performance.now(), samples = [];
      const sample = () => {
        const node = document.querySelector('#frequency-readout');
        samples.push({ elapsed: performance.now() - start, visible: Boolean(node?.getBoundingClientRect().height) });
      };
      setTimeout(sample, 2000);
      setTimeout(() => { sample(); resolve(samples); }, 3100);
    }, { once: true, capture: true }));
  });
  await page.touchscreen.tap(touch.x, touch.y);
  await expect(page.getByRole('tooltip')).toHaveText(touch.label);
  const selection = await page.locator('.meter[tabindex="0"]').getAttribute('aria-label');
  // Browsers can focus a tapped sample. Focus, but never the readout timer,
  // determines the remembered selection.
  const focusedLabel = await page.evaluate(() => document.activeElement.getAttribute('role') === 'meter'
    ? document.activeElement.getAttribute('aria-label') : '≈ 2000–2320 Hz');
  expect(selection).toBe(focusedLabel);
  const timing = await page.evaluate(() => window.readoutTiming);
  expect(timing.map(sample => sample.visible)).toEqual([true, false]);
  expect(timing[0].elapsed).toBeGreaterThanOrEqual(1900);
  expect(timing[0].elapsed).toBeLessThan(2900);
  expect(timing[1].elapsed).toBeGreaterThanOrEqual(3000);
  expect(timing[1].elapsed).toBeLessThan(3600);
  await expect(page.getByRole('tooltip')).toBeHidden();
  await expect(page.locator('.meter[tabindex="0"]')).toHaveAttribute('aria-label', selection);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('.meter[tabindex="0"]')).toBeFocused();
  await expect(page.getByRole('tooltip')).toHaveText(selection);

  const readExpiry = await watchReadoutExpiry(page);
  await page.touchscreen.tap(touch.x, touch.y);
  expect(await readExpiry()).toEqual(['pending']);
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'About Musical Lights', exact: true })).toBeVisible();
  await expect.poll(readExpiry).toEqual(['cancelled']);
  await expect(page.getByRole('meter')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('keyboard can exit fullscreen from the last sample and route re-entry starts at zero', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const fullscreen = page.getByRole('button', { name: 'Fullscreen', exact: true });
  await fullscreen.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+Tab');
  await expect(fullscreen).toBeFocused();
  await page.keyboard.press('Enter');
  const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true });
  await expect(exit).toBeFocused();
  const listening = page.getByRole('checkbox', { name: 'Listening', exact: true });
  const toolbar = [page.locator('.rotate-display'), page.getByRole('checkbox', { name: 'Phone motion', exact: true }),
    listening,
    page.getByRole('button', { name: 'Settings', exact: true })];
  await expect(listening).toBeEnabled();
  for (const control of toolbar) {
    await page.keyboard.press('Tab');
    await expect(control).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expectSample(page, 23);
  for (const control of [...toolbar].reverse()) {
    await page.keyboard.press('Shift+Tab');
    await expect(control).toBeFocused();
  }
  await page.keyboard.press('Shift+Tab');
  await expect(exit).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.site-header')).toBeVisible();
  await page.keyboard.press('Tab');
  await expectSample(page, 23);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(page.locator('.site-header')).toBeVisible();
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await expect(page.getByRole('meter')).toHaveCount(0);
  await page.keyboard.press('End');
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await fullscreen.focus();
  await page.keyboard.press('Tab');
  await expectSample(page, 0);
  expect(errors).toEqual([]);
});

test('pointer crossings preserve the readout for the keyboard-focused sample', async ({ page }) => {
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('End');
  await expectSample(page, 23);
  const other = await meterPoint(page, page.getByRole('meter').first());
  await page.mouse.move(other.x, other.y);
  await expectSample(page, 23);
  const focused = await meterPoint(page, page.getByRole('meter').last());
  await page.mouse.move(focused.x, focused.y);
  await page.mouse.move(0, 0);
  await expectSample(page, 23);
  await page.keyboard.press('Tab');
  // Tab can scroll the larger graph out of view to expose the angle slider.
  // Resolve the native hit point again after that layout change.
  const afterTab = await meterPoint(page, page.getByRole('meter').first());
  await page.mouse.move(afterTab.x, afterTab.y);
  await expect(page.getByRole('tooltip')).toHaveText(afterTab.label);
});
