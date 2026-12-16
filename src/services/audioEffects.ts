import { type Preferences } from "./playerPreferences";

export const equalizerBands = [80, 250, 1000, 4000, 10000] as const;
type RoutedContext = AudioContext & { setSinkId?: (device: string) => Promise<void> };
type Graph = {
  source: MediaElementAudioSourceNode;
  bass: BiquadFilterNode; eq: BiquadFilterNode[]; balance: StereoPannerNode;
  convolver: ConvolverNode; wet: GainNode; limiter: DynamicsCompressorNode; analyser: AnalyserNode; bins: Uint8Array<ArrayBuffer>;
};

export function eqCurve(prefs: Preferences) {
  return prefs.rememberEq ? prefs.deviceEq[prefs.outputDevice || "@system"] ?? prefs.eq : prefs.eq;
}

function isSafeSource(source: string) {
  if (!source) return false;
  try {
    const url = new URL(source, location.href);
    // Only attach a media source node where Web Audio can actually access the samples.
    return url.origin === location.origin && ["blob:", "http:", "https:"].includes(url.protocol);
  } catch { return false; }
}

function makeSurfImpulse(context: AudioContext) {
  const rate = context.sampleRate;
  const impulse = context.createBuffer(2, Math.ceil(rate * 3.2), rate);
  const echoes = [[.17, .62], [.39, .45], [.67, .34], [1.01, .25], [1.42, .17], [1.91, .11]];
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel);
    echoes.forEach(([delay, gain], index) => {
      const leadingSide = index % 2 === channel;
      const frame = Math.round((delay + (leadingSide ? 0 : .023)) * rate);
      const level = gain * (leadingSide ? 1 : .55);
      samples[frame] += level * .72;
      samples[frame + 1] += level * .20;
      samples[frame + 2] += level * .08;
    });

    // A few clusters of short, bright reflections break up the tail between the large echoes.
    for (const [swell, strength] of [[.72, .12], [1.22, .10], [1.81, .075], [2.26, .048]]) {
      for (let grain = 0; grain < 24; grain++) {
        const progress = (grain + .4) / 24;
        const jitter = Math.sin(grain * 17.13 + channel * 4.7) * .004;
        const frame = Math.round((swell + .37 * progress ** 1.65 + channel * .012 + jitter) * rate);
        const amplitude = Math.sin(Math.PI * progress) * strength * (grain % 2 ? -1 : 1);
        samples[frame] += amplitude;
        samples[frame + 3] -= amplitude * .75;
      }
    }
  }
  return impulse;
}

export class AudioEffects {
  private context: RoutedContext | null = null;
  private graphs = new WeakMap<HTMLAudioElement, Graph>();
  private impulses = new Map<Preferences["reverb"], AudioBuffer>();

  hasGraph(audio: HTMLAudioElement) { return this.graphs.has(audio); }
  canProcess(audio: HTMLAudioElement) {
    return isSafeSource(audio.src) || (audio.crossOrigin === "anonymous" && /^https?:/.test(audio.src));
  }
  dispose(audio: HTMLAudioElement) {
    const graph = this.graphs.get(audio);
    if (!graph) return;
    graph.source.disconnect();
    graph.bass.disconnect();
    graph.eq.forEach(band => band.disconnect());
    graph.balance.disconnect();
    graph.convolver.disconnect();
    graph.wet.disconnect();
    graph.limiter.disconnect();
    graph.analyser.disconnect();
    this.graphs.delete(audio);
  }

  async route(id: string) {
    if (this.context?.setSinkId) await this.context.setSinkId(id);
    else if (id) throw new Error("Встроенные эффекты на этом устройстве поддерживают только системный выход.");
  }

  async prepare(audio: HTMLAudioElement, prefs: Preferences, current: () => HTMLAudioElement | null, visualize = false) {
    const existing = this.graphs.get(audio);
    if (existing) { this.update(audio, prefs); return; }
    const enabled = prefs.bassBoost || prefs.channelBalance || prefs.reverb !== "off" ||
      prefs.beatPulse || prefs.timbreLighting || eqCurve(prefs).some(Boolean);
    if ((!enabled && !visualize) || !this.canProcess(audio) || typeof AudioContext === "undefined") return;
    const sourceUrl = audio.src;
    try {
      const ctx: RoutedContext = this.context ??= new AudioContext();
      if (prefs.outputDevice && !ctx.setSinkId) return;
      if (ctx.state !== "running") await ctx.resume();
      if (audio.src !== sourceUrl || this.graphs.has(audio) || ctx.state !== "running") return;
      if (ctx.setSinkId && prefs.outputDevice) await this.route(prefs.outputDevice);
      if (audio.src !== sourceUrl || current() !== audio || this.graphs.has(audio)) return;
      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf"; bass.frequency.value = 120;
      const eq = equalizerBands.map(frequency => {
        const node = ctx.createBiquadFilter();
        node.type = "peaking"; node.frequency.value = frequency; node.Q.value = .9;
        return node;
      });
      const balance = ctx.createStereoPanner();
      const convolver = ctx.createConvolver();
      const wet = ctx.createGain();
      wet.gain.value = 0;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = 0;
      limiter.knee.value = 0;
      limiter.ratio.value = 16;
      limiter.attack.value = .002;
      limiter.release.value = .12;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = .45;
      let last: AudioNode = bass;
      for (const filter of eq) { last.connect(filter); last = filter; }
      last.connect(balance);
      balance.connect(limiter);
      balance.connect(convolver).connect(wet).connect(limiter);
      limiter.connect(analyser);
      analyser.connect(ctx.destination);
      const source = ctx.createMediaElementSource(audio);
      source.connect(bass);
      this.graphs.set(audio, { source, bass, eq, balance, convolver, wet, limiter, analyser, bins: new Uint8Array(analyser.frequencyBinCount) });
      this.update(audio, prefs);
    } catch { /* Unsupported nodes leave the ordinary audio path active. */ }
  }

  update(audio: HTMLAudioElement, prefs: Preferences) {
    const node = this.graphs.get(audio);
    const ctx = this.context;
    if (!node || !ctx) return;
    const time = ctx.currentTime;
    node.bass.gain.setTargetAtTime(prefs.bassBoost * .12, time, .03);
    node.balance.pan.setTargetAtTime(prefs.channelBalance / 100, time, .03);
    const curve = eqCurve(prefs);
    node.eq.forEach((band, i) => band.gain.setTargetAtTime(curve[i], time, .03));
    const setting = prefs.reverb;
    if (setting !== "off") {
      let impulse = this.impulses.get(setting);
      if (!impulse && setting === "surf") {
        impulse = makeSurfImpulse(ctx);
        this.impulses.set(setting, impulse);
      }
      if (!impulse && setting !== "surf") {
        const duration = { room: .45, club: 1.05, hall: 2.1 }[setting];
        impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
          const samples = impulse.getChannelData(channel);
          for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
        }
        this.impulses.set(setting, impulse);
      }
      if (impulse && node.convolver.buffer !== impulse) {
        node.convolver.normalize = setting !== "surf";
        node.convolver.buffer = impulse;
      }
    }
    const wetLevel = setting === "surf" ? .70 : setting === "off" ? 0 : .26;
    node.wet.gain.setTargetAtTime(wetLevel, time, .06);
  }

  levels(audio: HTMLAudioElement) {
    const node = this.graphs.get(audio);
    if (!node || !this.context || audio.paused) return null;
    node.analyser.getByteFrequencyData(node.bins);
    const bin = this.context.sampleRate / node.analyser.fftSize;
    const mean = (low: number, high: number) => {
      const start = Math.max(1, Math.floor(low / bin));
      const end = Math.max(start + 1, Math.min(node.bins.length, Math.ceil(high / bin)));
      let sum = 0;
      for (let i = start; i < end; i++) sum += node.bins[i];
      return sum / ((end - start) * 255);
    };
    return { bass: mean(40, 175), mids: mean(175, 1900), treble: mean(1900, 7800) };
  }
}
