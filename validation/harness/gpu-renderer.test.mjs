import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requireHardwareRenderer, requireCiRenderer, renderingEvidence, hardwareBrowserOptions } from '../gpu-renderer.mjs';

test('GPU validation rejects missing or software renderers', () => {
  for (const renderer of [null, '', 'ANGLE (SwiftShader)', 'llvmpipe', 'softpipe', 'Software Rasterizer']) {
    assert.throws(() => requireHardwareRenderer(renderer), /requires/);
  }
  const hardware = 'ANGLE (Mesa, virgl (Mesa Intel(R) UHD Graphics), OpenGL 4.3)';
  assert.equal(requireHardwareRenderer(hardware), hardware);
});

test('native software evidence overrides a masked WebKit renderer without relabelling hardware', () => {
  const native = [{ pid: 7, tasks: [{ tid: 8, name: 'llvmpipe-0' }] }];
  const result = renderingEvidence('webkit', 'Apple GPU', native, 'linux');
  assert.equal(result.kind, 'software');
  assert.deepEqual(result.softwareThreads, [{ pid: 7, tid: 8, name: 'llvmpipe-0' }]);
  assert.equal(renderingEvidence('webkit', 'Apple GPU', [], 'linux').kind, 'unverified');
  assert.equal(renderingEvidence('webkit', 'Apple GPU', [], 'darwin').kind, 'hardware');
  assert.equal(renderingEvidence('chromium', 'ANGLE (SwiftShader)', [], 'linux').kind, 'software');
  assert.equal(renderingEvidence('chromium', 'ANGLE (Mesa, virgl (Mesa Intel UHD Graphics))', [], 'linux').kind, 'hardware');
  for (const renderer of [null, '']) assert.equal(renderingEvidence('webkit', renderer, [], 'linux').kind, 'unverified');
});

test('GPU CI accepts qualified Intel and NVIDIA rendering and rejects software fallback', () => {
  for (const renderer of ['ANGLE (Mesa, virgl (Tesla T4))', 'ANGLE (NVIDIA, NVIDIA GeForce RTX)',
    'ANGLE (Mesa, virgl (Mesa Intel(R) UHD Graphics (CML GT2)), OpenGL 4.3)']) {
    assert.equal(requireCiRenderer(renderer), renderer);
  }
  for (const renderer of [null, '', 'ANGLE (SwiftShader)', 'llvmpipe',
    'ANGLE (Intel, SwiftShader)', 'AMD Radeon', 'Apple GPU']) {
    assert.throws(() => requireCiRenderer(renderer), /requires/);
  }
});

test('Linux WebKit reserves a software renderer thread without changing Chromium hardware options', () => {
  const webkit = hardwareBrowserOptions('webkit', 'linux');
  assert.equal(webkit.env.LP_NUM_THREADS, '1');
  assert.equal(webkit.env.PATH, process.env.PATH);
  assert.deepEqual(hardwareBrowserOptions('webkit', 'darwin'), {});
  assert.deepEqual(hardwareBrowserOptions('chromium', 'linux'), {
    channel: 'chromium', args: ['--use-gl=angle', '--use-angle=gl', '--enable-gpu'],
  });
  assert.deepEqual(hardwareBrowserOptions('chromium', 'darwin'), {
    channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'],
  });
});
