// Deterministic percussion for delivery/lifecycle checks. Real-music accuracy
// belongs to the independently labeled Rust fixtures, not this synthetic input.
// Use 100→150 for delivery: the existing estimator interprets the shared period
// of a 120→180 pulse transition as 60 BPM, both before and after this repair.
export function tempoPCM(seconds, bpm, rate = 48000) {
  return Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => {
    const time = i / rate, beat = Math.max(0, 1 - (time % (60 / bpm)) / .06);
    return .04 * beat * (Math.sin(2 * Math.PI * 80 * time) + .5 * Math.sin(2 * Math.PI * 1000 * time));
  });
}

// Count the PCM samples delivered by a synthetic microphone graph. Chromium
// can repeat or skip its worklet frame index while this graph delivers PCM.
// Real microphone clock recovery is covered by audio-recovery.spec.mjs.
async function continuousSyntheticMicrophoneClock(page) {
  // Chromium AudioWorklet module requests bypass Playwright routing.
  await page.addInitScript(() => {
    if (!globalThis.AudioWorklet) return;
    const load = AudioWorklet.prototype.addModule;
    window.syntheticMicrophoneWorkletLoads = 0;
    AudioWorklet.prototype.addModule = async function(url, options) {
      const module = new URL(url, document.baseURI);
      if (!module.pathname.endsWith('/loudness/processor.js')) return load.call(this, url, options);
      const response = await fetch(module);
      if (!response.ok) throw new Error(`Cannot load synthetic microphone worklet: ${response.status}`);
      const source = await response.text();
      const capture = 'return this.analyze(samples, currentFrame);';
      if (!source.includes(capture)) throw new Error('Cannot locate the capture sample clock');
      const fixture = source.replace(capture, `
        const firstSample = this.syntheticMicrophoneFrame ?? currentFrame;
        this.syntheticMicrophoneFrame = firstSample + samples.length;
        return this.analyze(samples, firstSample);
      `);
      const modified = URL.createObjectURL(new Blob([fixture], { type: 'text/javascript' }));
      try {
        await load.call(this, modified, options);
        window.syntheticMicrophoneWorkletLoads++;
      } finally {
        URL.revokeObjectURL(modified);
      }
    };
  });
}

export async function tempoMicrophone(page) {
  await continuousSyntheticMicrophoneClock(page);
  await page.addInitScript(`window.tempoPCM = ${tempoPCM.toString()};`);
  await page.addInitScript(() => {
    const Context = window.AudioContext, Node = window.AudioWorkletNode;
    window.tempoCapture = { contexts: [], nodes: [], tracks: [], packets: 0 };
    window.AudioContext = class extends Context {
      constructor(...args) { super(...args); tempoCapture.contexts.push(this); }
    };
    window.AudioWorkletNode = class extends Node {
      constructor(context, name, options) {
        super(context, name, options);
        if (name !== 'loudness-processor') return;
        tempoCapture.nodes.push(this);
        this.port.addEventListener('message', ({ data }) => {
          if (data.type === 'frame') { tempoCapture.last = data; tempoCapture.packets++; }
        });
      }
    };
    MediaDevices.prototype.getUserMedia = async () => {
      const context = tempoCapture.contexts.at(-1);
      const destination = context.createMediaStreamDestination();
      const pulseSource = bpm => {
        // Six seconds contains a whole number of beats at both fixture tempos.
        const samples = tempoPCM(6, bpm, context.sampleRate);
        const buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.copyToChannel(samples, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(destination);
        return source;
      };
      const initial = pulseSource(100);
      const start = context.currentTime;
      initial.start(start);
      tempoCapture.advance = () => {
        // Keep the microphone stream and its samples running through the change.
        // Switch sources on the next 100 BPM beat with time to schedule both.
        const beat = 60 / 100;
        const next = pulseSource(150);
        const at = start + Math.ceil((context.currentTime - start + .01) / beat) * beat;
        next.start(at);
        initial.stop(at);
      };
      const track = destination.stream.getAudioTracks()[0];
      Object.defineProperty(track, 'getSettings', { value: () => ({ sampleRate: 48000,
        autoGainControl: false, echoCancellation: false, noiseSuppression: false, deviceId: 'tempo-test-input' }) });
      tempoCapture.tracks.push(track);
      return destination.stream;
    };
  });
}
