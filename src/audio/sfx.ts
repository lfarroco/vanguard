import type { UnitTypeId } from '../game/types'

export type SfxKind =
  | 'click'
  | 'page'
  | 'select_unit'
  | 'march'
  | 'halt'
  | 'fortify'
  | 'group'
  | 'deploy'
  | 'clash'
  | 'conquest'
  | 'loss'
  | 'build'
  | 'retreat'
  | 'promote'
  | 'warhorn'
  | 'victory'
  | 'defeat'

let audioCtx: AudioContext | null = null
let muted = false
let cachedNoiseBuffer: AudioBuffer | null = null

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

const getNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer
  }
  const len = Math.floor(ctx.sampleRate * 0.6)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1
  }
  cachedNoiseBuffer = buf
  return buf
}

const playTone = (
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
  cutoff?: number,
) => {
  const now = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, duration * 0.25))
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  if (cutoff) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(cutoff, now)
    osc.connect(filter)
    filter.connect(gain)
  } else {
    osc.connect(gain)
  }
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

const playNoise = (
  ctx: AudioContext,
  duration: number,
  gainPeak: number,
  filterType: BiquadFilterType,
  freq: number,
  endFreq: number,
  delay = 0,
  q = 1.2,
) => {
  const now = ctx.currentTime + delay
  const src = ctx.createBufferSource()
  src.buffer = getNoiseBuffer(ctx)

  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.Q.setValueAtTime(q, now)
  filter.frequency.setValueAtTime(freq, now)
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.012, duration * 0.2))
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  src.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  src.start(now)
  src.stop(now + duration + 0.02)
}

const playBootStomp = (ctx: AudioContext, delay = 0, peak = 0.17) => {
  playTone(ctx, 138, 42, 0.11, 'triangle', peak, delay)
  playNoise(ctx, 0.075, peak * 0.55, 'lowpass', 520, 140, delay, 1.0)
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

export const playRecruitSfx = (unitType: UnitTypeId) => {
  const ctx = getContext()
  if (!ctx) return

  if (unitType === 'footmen') {
    playBootStomp(ctx, 0, 0.14)
    playTone(ctx, 880, 620, 0.14, 'triangle', 0.08, 0.04)
    playNoise(ctx, 0.12, 0.06, 'bandpass', 2400, 3800, 0.03, 3.0)
  } else if (unitType === 'archers') {
    playTone(ctx, 210, 145, 0.12, 'triangle', 0.11, 0)
    playNoise(ctx, 0.16, 0.09, 'bandpass', 1800, 4200, 0.04, 2.6)
  } else if (unitType === 'knights') {
    playNoise(ctx, 0.045, 0.11, 'bandpass', 720, 420, 0, 2.2)
    playNoise(ctx, 0.045, 0.09, 'bandpass', 880, 500, 0.075, 2.2)
    playNoise(ctx, 0.05, 0.12, 'bandpass', 740, 400, 0.15, 2.2)
    playTone(ctx, 587, 880, 0.16, 'triangle', 0.065, 0.16)
  } else if (unitType === 'mages') {
    playTone(ctx, 659.25, 659.25, 0.24, 'sine', 0.075, 0)
    playTone(ctx, 987.77, 987.77, 0.26, 'sine', 0.07, 0.07)
    playTone(ctx, 1318.5, 1318.5, 0.34, 'triangle', 0.065, 0.14)
    playNoise(ctx, 0.24, 0.04, 'highpass', 3200, 5500, 0.05, 1.5)
  } else if (unitType === 'paladins') {
    playTone(ctx, 293.66, 293.66, 0.38, 'triangle', 0.08, 0)
    playTone(ctx, 440, 440, 0.4, 'sine', 0.08, 0.04)
    playTone(ctx, 587.33, 587.33, 0.44, 'triangle', 0.075, 0.08)
    playTone(ctx, 739.99, 739.99, 0.46, 'sine', 0.065, 0.12)
  } else if (unitType === 'siege') {
    playTone(ctx, 160, 90, 0.06, 'square', 0.06, 0, 500)
    playTone(ctx, 180, 100, 0.06, 'square', 0.06, 0.075, 500)
    playTone(ctx, 200, 110, 0.06, 'square', 0.06, 0.15, 500)
    playTone(ctx, 96, 38, 0.18, 'triangle', 0.18, 0.22)
    playNoise(ctx, 0.12, 0.09, 'lowpass', 420, 120, 0.22)
  } else if (unitType === 'gryphons') {
    playNoise(ctx, 0.2, 0.09, 'bandpass', 520, 1600, 0, 1.4)
    playTone(ctx, 1480, 920, 0.26, 'sawtooth', 0.055, 0.06, 2600)
    playNoise(ctx, 0.18, 0.07, 'bandpass', 480, 1300, 0.19, 1.4)
  } else {
    playSfx('build')
  }
}

export const playSfx = (kind: SfxKind) => {
  const ctx = getContext()
  if (!ctx) return

  if (kind === 'click') {
    playTone(ctx, 520, 340, 0.055, 'triangle', 0.06)
  } else if (kind === 'page') {
    playNoise(ctx, 0.09, 0.045, 'bandpass', 1600, 900, 0, 1.5)
    playTone(ctx, 380, 480, 0.06, 'triangle', 0.035, 0.01)
  } else if (kind === 'select_unit') {
    playBootStomp(ctx, 0, 0.18)
    playBootStomp(ctx, 0.024, 0.1)
    playNoise(ctx, 0.05, 0.045, 'bandpass', 2200, 1400, 0.015, 2.5)
  } else if (kind === 'march') {
    playBootStomp(ctx, 0, 0.17)
    playBootStomp(ctx, 0.13, 0.14)
    playBootStomp(ctx, 0.26, 0.18)
    playTone(ctx, 293.66, 329.63, 0.16, 'sawtooth', 0.05, 0.13, 1200)
    playTone(ctx, 440, 440, 0.22, 'sawtooth', 0.055, 0.26, 1300)
  } else if (kind === 'halt') {
    playBootStomp(ctx, 0, 0.14)
    playTone(ctx, 260, 175, 0.12, 'triangle', 0.08, 0.02)
  } else if (kind === 'fortify') {
    playTone(ctx, 130, 52, 0.15, 'triangle', 0.18, 0)
    playNoise(ctx, 0.11, 0.11, 'lowpass', 720, 180, 0)
    playTone(ctx, 330, 294, 0.18, 'sawtooth', 0.045, 0.09, 950)
  } else if (kind === 'group') {
    playBootStomp(ctx, 0, 0.14)
    playTone(ctx, 392, 523.25, 0.16, 'triangle', 0.085, 0.04)
    playTone(ctx, 587.33, 587.33, 0.2, 'triangle', 0.08, 0.14)
  } else if (kind === 'deploy') {
    playTone(ctx, 440, 440, 0.12, 'triangle', 0.07, 0)
    playTone(ctx, 587.33, 587.33, 0.2, 'triangle', 0.08, 0.1)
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
  } else if (kind === 'victory') {
    playTone(ctx, 293.66, 293.66, 0.22, 'sawtooth', 0.07, 0, 1400)
    playTone(ctx, 369.99, 369.99, 0.22, 'sawtooth', 0.07, 0.18, 1400)
    playTone(ctx, 440, 440, 0.22, 'sawtooth', 0.08, 0.36, 1500)
    playTone(ctx, 587.33, 587.33, 0.65, 'sawtooth', 0.09, 0.54, 1600)
    playTone(ctx, 440, 440, 0.65, 'triangle', 0.07, 0.54)
  } else if (kind === 'defeat') {
    playTone(ctx, 329.63, 329.63, 0.28, 'sawtooth', 0.065, 0, 900)
    playTone(ctx, 311.13, 311.13, 0.28, 'sawtooth', 0.065, 0.26, 850)
    playTone(ctx, 293.66, 293.66, 0.32, 'sawtooth', 0.065, 0.52, 800)
    playTone(ctx, 220, 208, 0.68, 'sawtooth', 0.07, 0.8, 700)
  }
}
