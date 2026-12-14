import { assertBrowserEnvironment } from './browser-environment.mjs';
assertBrowserEnvironment();
// Measure the full transition and a fixed two-second recovery period.
// Host browser measurements are not physical-phone acceptance.
import { chromium, webkit, devices } from '@playwright/test';
import { fullscreenRecovery, retainFullscreenResult, validateFullscreenResult } from './fullscreen-evidence.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hardwareBrowserOptions, requireHardwareRenderer, renderingEvidence } from './gpu-renderer.mjs';
import startup from './browser-startup.mjs';
import { nativeProcessSnapshot } from './browser-stall.mjs';
import { staticPreview } from './static-preview.mjs';
const [origin, output, clean] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node validation/fullscreen-timing.mjs ORIGIN OUTPUT [--expect-clean]');
const hardware = process.argv.includes('--hardware');
const finishBrowserAudit = await startup({filteredProjects:['chromium','webkit'].map(browserName=>({name:browserName,use:{browserName, launchOptions: hardware ? hardwareBrowserOptions(browserName) : {}}}))});
try {
const results=[];
for (const gapCap of [60, 2000]) for (const [name,engine,profile] of [['chromium',chromium,{}],['webkit',webkit,devices['iPhone 13']]]) {
  const browser=await engine.launch(hardware ? hardwareBrowserOptions(name) : {});
  try {
    const context=await browser.newContext({...profile,viewport:{width:390,height:844}});
    await staticPreview(context,origin);
    await context.addInitScript(()=>{Object.defineProperty(document,'fullscreenEnabled',{value:false});Element.prototype.requestFullscreen=undefined;});
    await context.addInitScript(gapCap => {
      localStorage.setItem('musical-lights-display-v1', JSON.stringify({version:2,activeGapCap:gapCap}));
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = values => {
        if (values instanceof Uint32Array && values.length === 1) { values[0] = 1; return values; }
        return random(values);
      };
    }, gapCap);
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const sampler=await readFile(new URL('./fullscreen-sampler.mjs',import.meta.url));
    await page.route('**/fullscreen-sampler.mjs',route=>route.fulfill({body:sampler,contentType:'text/javascript'}));
    await page.goto(`${origin}/advanced/`);
    await page.waitForFunction(()=>document.querySelector('#dancinglights')?.physics?.current);
    const gpu = await page.evaluate(() => {
      const gl = document.querySelector('#dancinglights').physics.renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null;
    });
    if (hardware && name === 'chromium') requireHardwareRenderer(gpu);
    const exit=page.getByRole('button',{name:'Exit fullscreen',exact:true}); if(await exit.isVisible())await exit.click();
    await page.locator('.diagnostics-controls').evaluate(node => { node.open = true; });
    await page.locator('.input-source').selectOption('generated');
    await page.locator('.review-start').click();
    await page.waitForFunction(()=>document.querySelector('#dancinglights').physics.report.acceptanceWorkload());
    await page.locator('.diagnostics-controls').evaluate(node=>{node.open=false;});
    await page.locator('#dancinglights').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#dancinglights').physics.sceneVisible);
    await page.waitForTimeout(2000);
    const rendering = renderingEvidence(name, gpu, process.platform === 'linux' ? await nativeProcessSnapshot() : []);
    if (hardware && name === 'chromium') assert.equal(rendering.kind, 'hardware', 'Chromium hardware rendering is required');
    await page.evaluate(async()=>{
      const v=document.querySelector('#dancinglights').physics;
      const {recordFullscreenFrames}=await import('/fullscreen-sampler.mjs');
      window.marks=[];window.stopFullscreenFrames=recordFullscreenFrames(v);window.fullscreenBaselineFrame=v.metrics.frames;
    });
    await page.waitForFunction(()=>document.querySelector('#dancinglights').physics.metrics.frames>fullscreenBaselineFrame+1);
    await page.waitForTimeout(500);
    for (const event of ['enter','landscape','portrait','exit']) {
      await page.evaluate(event=>marks.push({event,t:performance.now()}),event);
      if(event==='enter')await page.getByRole('button',{name:'Fullscreen',exact:true}).click();
      if(event==='landscape')await page.setViewportSize({width:844,height:390});
      if(event==='portrait')await page.setViewportSize({width:390,height:844});
      if(event==='exit')await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();
      await page.waitForTimeout(fullscreenRecovery.afterMs + fullscreenRecovery.durationMs + 200);
    }
    const data=await page.evaluate(()=>{
      const samples=stopFullscreenFrames();const v=document.querySelector('#dancinglights').physics;
      return{timeOrigin:performance.timeOrigin,ballMesh:{vertices:v.balls.geometry.attributes.position.count,triangles:v.balls.geometry.index.count/3},ballSettings:Array.from(v.current.slice(v.layout[30],v.layout[30]+3)),seed:v.seed,layout:v.layout,samples,marks,snapshots:v.timing.snapshots,discardedSimulationMs:v.metrics.discardedSimulationMs,workload:v.report.audioState};
    });
    assert.equal(data.seed,1,'Comparison seed must be identical');
    const build=await page.evaluate(()=>import(document.querySelector('meta[name="musical-lights-assets"]').content + 'physics/build.js').then(module=>module.build));
    const result=await retainFullscreenResult(output,results,{gapCapCm:gapCap,browser:name,version:browser.version(),physicalPhone:false,hardwareRequested:hardware,gpu,rendering,origin,build,errors,timingSource:'submitted-frames',...data});
    console.log(JSON.stringify({gapCapCm:gapCap,browser:name,windows:result.windows,errors}));
    await context.close();
  } finally {await browser.close();}
}
if(clean==='--expect-clean')for(const result of results)validateFullscreenResult(result);
} finally { await finishBrowserAudit(); }
