import { getSharedAudioContext, isSfxMuted } from './sfx'

export type MusicTrack = 'title' | 'game' | 'none'

const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12)

type TrackPattern = {
  stepMs: number
  melody: Array<number | null>
  bass: Array<number | null>
  arp: Array<number | null>
  drumSteps: number[]
}

const TRACKS: Record<'title' | 'game', TrackPattern> = {
  title: {
    stepMs: 260,
    melody: [
      62, null, 65, 69, 74, null, 72, 69,
      67, null, 69, 70, 69, null, null, null,
      62, null, 65, 69, 76, null, 74, 72,
      74, null, 72, 69, 69, null, null, null,
    ],
    bass: [
      38, null, null, null, 38, null, null, null,
      43, null, null, null, 45, null, null, null,
      46, null, null, null, 48, null, null, null,
      50, null, null, null, 45, null, null, null,
    ],
    arp: [
      50, 57, 62, 57, 50, 57, 62, 57,
      55, 62, 67, 62, 57, 64, 69, 64,
      58, 65, 70, 65, 60, 67, 72, 67,
      62, 69, 74, 69, 57, 64, 69, 64,
    ],
    drumSteps: [0, 4, 8, 12, 16, 20, 24, 28, 30],
  },
  game: {
    stepMs: 360,
    melody: [
      64, null, 67, null, 71, null, 69, null,
      67, null, 64, null, 62, null, null, null,
      64, null, 67, null, 74, null, 71, null,
      69, null, 67, null, 64, null, null, null,
    ],
    bass: [
      40, null, null, null, null, null, null, null,
      43, null, null, null, 38, null, null, null,
      48, null, null, null, 47, null, null, null,
      45, null, null, null, 40, null, null, null,
    ],
    arp: [
      52, 59, 64, 59, 52, 59, 64, 59,
      55, 62, 67, 62, 50, 57, 62, 57,
      48, 55, 60, 55, 55, 59, 62, 59,
      57, 60, 64, 60, 52, 59, 64, 59,
    ],
    drumSteps: [0, 16],
  },
}

let currentTrack: MusicTrack = 'none'
let stepIndex = 0
let timerId: number | null = null
let musicEnabled = true

const playVoice = (
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  cutoff: number,
) => {
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(cutoff, now)

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.03)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + duration + 0.04)
}

const playWarDrum = (ctx: AudioContext, gainPeak: number) => {
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(115, now)
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.22)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + 0.26)
}

const tickSequencer = () => {
  if (currentTrack === 'none' || !musicEnabled || isSfxMuted()) return
  const ctx = getSharedAudioContext()
  if (!ctx || ctx.state !== 'running') return

  const pat = TRACKS[currentTrack]
  const idx = stepIndex % pat.melody.length
  const isTitle = currentTrack === 'title'

  const melNote = pat.melody[idx]
  if (melNote !== null) {
    playVoice(
      ctx,
      midiToFreq(melNote),
      isTitle ? 0.62 : 0.78,
      isTitle ? 'sawtooth' : 'triangle',
      isTitle ? 0.042 : 0.034,
      isTitle ? 1100 : 1400,
    )
  }

  const bassNote = pat.bass[idx]
  if (bassNote !== null) {
    playVoice(
      ctx,
      midiToFreq(bassNote),
      isTitle ? 0.95 : 1.5,
      'sawtooth',
      isTitle ? 0.05 : 0.035,
      360,
    )
  }

  const arpNote = pat.arp[idx]
  if (arpNote !== null) {
    playVoice(
      ctx,
      midiToFreq(arpNote),
      isTitle ? 0.28 : 0.38,
      'triangle',
      isTitle ? 0.022 : 0.02,
      1600,
    )
  }

  if (pat.drumSteps.includes(idx)) {
    playWarDrum(ctx, isTitle ? 0.095 : 0.045)
  }

  stepIndex = (stepIndex + 1) % pat.melody.length
}

const stopTimer = () => {
  if (timerId !== null) {
    window.clearInterval(timerId)
    timerId = null
  }
}

export const setMusicTrack = (track: MusicTrack) => {
  if (typeof window === 'undefined') return
  if (track === currentTrack && timerId !== null) return
  currentTrack = track
  stepIndex = 0
  stopTimer()
  if (track === 'none') return
  const pat = TRACKS[track]
  timerId = window.setInterval(tickSequencer, pat.stepMs)
}

export const setMusicEnabled = (enabled: boolean) => {
  musicEnabled = enabled
}

export const unlockMusicAudio = () => {
  const ctx = getSharedAudioContext()
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume()
  }
}
