// Resolve native hit points from one coherent layout. A source can split at
// the seam; choose its wider pointer surface and retain its source identity.
function hitPoints(meters) {
  return meters.map(meter => {
    const graph = meter.closest('#dancinglights');
    const index = [...graph.querySelectorAll('[role=meter]')].indexOf(meter);
    const copy = graph.querySelector(`.bark-copy[data-source-band="${index}"]`);
    const surfaces = [meter, copy].filter(Boolean).map(node => node.getBoundingClientRect())
      .sort((a, b) => b.width - a.width);
    for (const box of surfaces) {
      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
      const hit = meter.ownerDocument.elementFromPoint(x, y)?.closest('[role=meter], .bark-copy');
      if (hit !== meter && (!copy || hit !== copy)) continue;
      return { x, y, label: meter.getAttribute('aria-label'), color: getComputedStyle(meter).getPropertyValue('--band-color').trim() };
    }
    throw new Error('Input point must hit the requested spectrum source');
  });
}
export async function meterPoint(page, meter, { scroll = true } = {}) {
  // Expanded-layout checks already prove the fixed scene fits the viewport.
  // Avoid an extra actionability/render round trip there; hitPoints still
  // requires the real browser hit to identify the requested source.
  if (scroll) await page.locator('.spectrum-panel').scrollIntoViewIfNeeded();
  return (await meter.evaluateAll(hitPoints))[0];
}
export async function meterPoints(page) {
  await page.locator('.spectrum-panel').scrollIntoViewIfNeeded();
  return page.getByRole('meter').evaluateAll(hitPoints);
}

// Observe real timer handles so route cleanup can be checked without sleeping
// past the deadline. The browser still owns scheduling and runs the callbacks.
export async function watchReadoutExpiry(page) {
  const tracked = await page.evaluateHandle(() => {
    const setTimeout = window.setTimeout.bind(window);
    const clearTimeout = window.clearTimeout.bind(window);
    const timers = new Map();
    window.setTimeout = (callback, delay, ...args) => {
      const id = setTimeout(callback, delay, ...args);
      if (delay === 3000) timers.set(id, 'pending');
      return id;
    };
    window.clearTimeout = id => {
      clearTimeout(id);
      if (timers.has(id)) timers.set(id, 'cancelled');
    };
    return timers;
  });
  return () => tracked.evaluate(timers => [...timers.values()]);
}
