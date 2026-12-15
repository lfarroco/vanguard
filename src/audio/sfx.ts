type SfxKind = 'click' | 'march' | 'clash' | 'conquest' | 'loss' | 'build' | 'retreat'

let audioCtx: AudioContext | null = null
let muted = false

const getContext = (): AudioContext | null => {
  if (muted || typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    audioCtx = new Ctor()
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume()
  }
  return audioCtx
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
  }
}
