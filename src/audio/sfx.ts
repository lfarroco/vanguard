type SfxKind =
  | 'click'
  | 'march'
  | 'clash'
  | 'conquest'
  | 'loss'
  | 'build'
  | 'retreat'
  | 'promote'
  | 'warhorn'

let audioCtx: AudioContext | null = null
let muted = false

export const getSharedAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    audioCtx = new Ctor()
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume()
  }
  return audioCtx
}

const getContext = (): AudioContext | null => {
  if (muted) return null
  return getSharedAudioContext()
}

const playTone = (
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
) => {
  const now = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

const playWarHorn = (ctx: AudioContext) => {
  const now = ctx.currentTime
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(420, now)
  filter.frequency.linearRampToValueAtTime(920, now + 0.45)
  filter.frequency.linearRampToValueAtTime(520, now + 1.9)

  const master = ctx.createGain()
  master.gain.setValueAtTime(0.0001, now)
  master.gain.linearRampToValueAtTime(0.16, now + 0.28)
  master.gain.setValueAtTime(0.14, now + 1.35)
  master.gain.exponentialRampToValueAtTime(0.0001, now + 2.05)

  filter.connect(master)
  master.connect(ctx.destination)

  const voices: Array<{ start: number; target: number; type: OscillatorType; gain: number }> = [
    { start: 98, target: 110, type: 'sawtooth', gain: 0.65 },
    { start: 147, target: 165, type: 'sawtooth', gain: 0.35 },
    { start: 220, target: 220, type: 'triangle', gain: 0.25 },
  ]
  for (const v of voices) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = v.type
    osc.frequency.setValueAtTime(v.start, now)
    osc.frequency.exponentialRampToValueAtTime(v.target, now + 0.32)
    osc.frequency.exponentialRampToValueAtTime(v.target * 0.96, now + 2.0)
    g.gain.value = v.gain
    osc.connect(g)
    g.connect(filter)
    osc.start(now)
    osc.stop(now + 2.1)
  }
}

export const setSfxMuted = (nextMuted: boolean) => {
  muted = nextMuted
}

export const isSfxMuted = (): boolean => muted

export const playSfx = (kind: SfxKind) => {
  const ctx = getContext()
  if (!ctx) return

  if (kind === 'click') {
    playTone(ctx, 520, 340, 0.055, 'triangle', 0.06)
  } else if (kind === 'march') {
    playTone(ctx, 145, 78, 0.11, 'triangle', 0.16, 0)
    playTone(ctx, 165, 88, 0.13, 'triangle', 0.15, 0.085)
    playTone(ctx, 294, 370, 0.16, 'sawtooth', 0.055, 0.09)
  } else if (kind === 'clash') {
    playTone(ctx, 220, 293, 0.24, 'sawtooth', 0.075, 0)
    playTone(ctx, 680, 260, 0.18, 'square', 0.05, 0.04)
  } else if (kind === 'conquest') {
    playTone(ctx, 330, 330, 0.18, 'triangle', 0.09, 0)
    playTone(ctx, 440, 440, 0.2, 'triangle', 0.09, 0.12)
    playTone(ctx, 554, 554, 0.32, 'triangle', 0.1, 0.24)
  } else if (kind === 'loss') {
    playTone(ctx, 554, 554, 0.18, 'triangle', 0.09, 0)
    playTone(ctx, 440, 440, 0.2, 'triangle', 0.09, 0.12)
    playTone(ctx, 330, 294, 0.36, 'triangle', 0.1, 0.24)
  } else if (kind === 'build') {
    playTone(ctx, 420, 620, 0.12, 'triangle', 0.08, 0)
    playTone(ctx, 640, 840, 0.18, 'sine', 0.07, 0.09)
  } else if (kind === 'retreat') {
    playTone(ctx, 320, 220, 0.28, 'sawtooth', 0.06, 0)
  } else if (kind === 'promote') {
    playTone(ctx, 523.25, 523.25, 0.11, 'triangle', 0.12, 0)
    playTone(ctx, 523.25, 523.25, 0.11, 'triangle', 0.12, 0.13)
    playTone(ctx, 659.25, 659.25, 0.14, 'triangle', 0.13, 0.26)
    playTone(ctx, 783.99, 783.99, 0.42, 'triangle', 0.15, 0.4)
    playTone(ctx, 392.0, 392.0, 0.42, 'sawtooth', 0.045, 0.4)
  } else if (kind === 'warhorn') {
    playWarHorn(ctx)
  }
}
