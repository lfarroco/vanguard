import { getSharedAudioContext, isSfxMuted } from './sfx'

export type MusicTrack = 'title' | 'game' | 'none'

type NoteSpec = {
  midi: number
  steps: number
  vel: number
}

type ChordSpec = {
  notes: number[]
  steps: number
  vel: number
}

type DrumHit = {
  kind: 'war' | 'soft' | 'timpani'
  vel: number
  midi?: number
}

type TrackScore = {
  stepMs: number
  length: number
  leadStyle: 'horn' | 'lute'
  padCutoff: number
  lead: Array<NoteSpec | null>
  counter: Array<NoteSpec | null>
  arp: Array<NoteSpec | null>
  bass: Array<NoteSpec | null>
  chords: Array<ChordSpec | null>
  drums: Array<DrumHit | null>
}

type MasterBus = {
  ctx: AudioContext
  dryIn: GainNode
  wetIn: GainNode
  masterGain: GainNode
  noiseBuffer: AudioBuffer
}

const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12)

const n = (midi: number, steps = 2, vel = 0.85): NoteSpec => ({ midi, steps, vel })

const makeTrackArray = <T,>(length: number): Array<T | null> => Array<T | null>(length).fill(null)

const placeNotes = (
  target: Array<NoteSpec | null>,
  entries: Array<[number, number, number, number?]>,
) => {
  for (const [step, midi, steps, vel] of entries) {
    if (step >= 0 && step < target.length) {
      target[step] = n(midi, steps, vel ?? 0.85)
    }
  }
}

const placeChords = (
  target: Array<ChordSpec | null>,
  entries: Array<[number, number[], number, number?]>,
) => {
  for (const [step, notes, steps, vel] of entries) {
    if (step >= 0 && step < target.length) {
      target[step] = { notes, steps, vel: vel ?? 0.55 }
    }
  }
}

const placeArpPattern = (
  target: Array<NoteSpec | null>,
  startStep: number,
  chordNotes: number[],
  pattern: Array<number | null>,
  vel = 0.65,
  durSteps = 1.6,
) => {
  for (let i = 0; i < pattern.length; i++) {
    const idx = pattern[i]
    const pos = startStep + i
    if (idx !== null && pos >= 0 && pos < target.length) {
      const midi = chordNotes[idx % chordNotes.length]
      target[pos] = n(midi, durSteps, vel)
    }
  }
}

const placeDrums = (
  target: Array<DrumHit | null>,
  entries: Array<[number, DrumHit['kind'], number, number?]>,
) => {
  for (const [step, kind, vel, midi] of entries) {
    if (step >= 0 && step < target.length) {
      target[step] = { kind, vel, midi }
    }
  }
}

const buildTitleTrack = (): TrackScore => {
  const length = 128
  const lead = makeTrackArray<NoteSpec>(length)
  const counter = makeTrackArray<NoteSpec>(length)
  const arp = makeTrackArray<NoteSpec>(length)
  const bass = makeTrackArray<NoteSpec>(length)
  const chords = makeTrackArray<ChordSpec>(length)
  const drums = makeTrackArray<DrumHit>(length)

  placeChords(chords, [
    [0, [50, 53, 57], 8, 0.52],
    [8, [48, 52, 55], 8, 0.5],
    [16, [46, 50, 53], 8, 0.52],
    [24, [48, 52, 55], 4, 0.48],
    [28, [45, 49, 52], 4, 0.56],
    [32, [50, 53, 57], 8, 0.56],
    [40, [53, 57, 60], 8, 0.58],
    [48, [55, 58, 62], 8, 0.58],
    [56, [45, 49, 52, 55], 8, 0.62],
    [64, [46, 50, 53], 8, 0.44],
    [72, [48, 53, 57], 8, 0.44],
    [80, [46, 50, 55], 8, 0.5],
    [88, [45, 49, 52], 8, 0.58],
    [96, [50, 53, 57, 62], 8, 0.68],
    [104, [48, 52, 55, 60], 8, 0.66],
    [112, [46, 50, 53], 4, 0.64],
    [116, [43, 50, 55], 4, 0.66],
    [120, [45, 49, 52], 4, 0.68],
    [124, [50, 53, 57], 4, 0.6],
  ])

  placeNotes(bass, [
    [0, 38, 4, 0.85], [4, 38, 4, 0.72],
    [8, 36, 4, 0.82], [12, 36, 4, 0.7],
    [16, 34, 4, 0.85], [20, 34, 4, 0.72],
    [24, 36, 4, 0.8], [28, 33, 4, 0.88],
    [32, 38, 4, 0.88], [36, 38, 4, 0.76],
    [40, 41, 4, 0.88], [44, 41, 4, 0.76],
    [48, 43, 4, 0.9], [52, 43, 4, 0.78],
    [56, 33, 4, 0.92], [60, 33, 4, 0.82],
    [64, 34, 8, 0.68],
    [72, 41, 8, 0.68],
    [80, 43, 8, 0.76],
    [88, 33, 4, 0.82], [92, 33, 4, 0.92],
    [96, 38, 4, 0.95], [100, 38, 4, 0.86],
    [104, 36, 4, 0.92], [108, 36, 4, 0.84],
    [112, 34, 4, 0.92], [116, 31, 4, 0.94],
    [120, 33, 4, 0.96], [124, 38, 4, 0.88],
  ])

  placeNotes(lead, [
    [0, 62, 3, 0.85], [3, 65, 1, 0.76], [4, 69, 4, 0.92],
    [8, 67, 2, 0.82], [10, 65, 2, 0.78], [12, 64, 3, 0.82], [15, 60, 1, 0.72],
    [16, 62, 2, 0.84], [18, 65, 2, 0.86], [20, 70, 3, 0.92], [23, 69, 1, 0.8],
    [24, 67, 4, 0.84], [28, 69, 4, 0.9],
    [32, 69, 2, 0.88], [34, 72, 2, 0.9], [36, 74, 4, 0.96],
    [40, 72, 2, 0.88], [42, 69, 2, 0.84], [44, 65, 2, 0.82], [46, 69, 2, 0.86],
    [48, 70, 3, 0.94], [51, 69, 1, 0.84], [52, 67, 2, 0.86], [54, 65, 2, 0.82],
    [56, 64, 4, 0.88], [60, 61, 4, 0.82],
    [80, 67, 3, 0.78], [83, 69, 1, 0.74], [84, 70, 4, 0.86],
    [88, 69, 4, 0.9], [92, 73, 4, 0.96],
    [96, 74, 3, 1.0], [99, 77, 1, 0.92], [100, 76, 2, 0.95], [102, 74, 2, 0.92],
    [104, 72, 3, 0.94], [107, 74, 1, 0.88], [108, 72, 2, 0.9], [110, 67, 2, 0.86],
    [112, 70, 2, 0.94], [114, 69, 2, 0.9], [116, 67, 2, 0.92], [118, 65, 2, 0.88],
    [120, 64, 2, 0.92], [122, 69, 2, 0.95], [124, 62, 4, 0.92],
  ])

  placeNotes(counter, [
    [12, 76, 2, 0.42], [14, 72, 2, 0.38],
    [28, 76, 4, 0.46],
    [44, 77, 2, 0.48], [46, 76, 2, 0.45],
    [60, 73, 4, 0.48],
    [64, 70, 3, 0.76], [67, 69, 1, 0.68], [68, 65, 4, 0.74],
    [72, 69, 2, 0.72], [74, 72, 2, 0.78], [76, 74, 3, 0.82], [79, 72, 1, 0.7],
    [80, 70, 4, 0.74], [84, 74, 4, 0.76],
    [88, 76, 4, 0.72], [92, 73, 4, 0.68],
    [100, 81, 4, 0.48],
    [108, 79, 4, 0.46],
    [124, 74, 4, 0.52],
  ])

  const heroicArp = [0, 1, 2, 1, 3, 2, 1, 2]
  const gentleArp = [0, null, 1, 2, 3, null, 2, 1]
  const titleBars: Array<[number, number[], Array<number | null>, number]> = [
    [0, [50, 57, 62, 65], heroicArp, 0.62],
    [8, [48, 55, 60, 64], heroicArp, 0.6],
    [16, [46, 53, 58, 62], heroicArp, 0.62],
    [24, [48, 55, 60, 64], [0, 1, 2, 1], 0.58],
    [28, [45, 52, 57, 61], [0, 1, 2, 3], 0.66],
    [32, [50, 57, 62, 65], heroicArp, 0.66],
    [40, [53, 57, 60, 65], heroicArp, 0.68],
    [48, [55, 58, 62, 67], heroicArp, 0.68],
    [56, [45, 52, 57, 61], heroicArp, 0.7],
    [64, [46, 53, 58, 62], gentleArp, 0.54],
    [72, [48, 53, 57, 60], gentleArp, 0.54],
    [80, [46, 50, 55, 58], heroicArp, 0.6],
    [88, [45, 52, 57, 61], heroicArp, 0.68],
    [96, [50, 57, 62, 65], heroicArp, 0.74],
    [104, [48, 55, 60, 64], heroicArp, 0.72],
    [112, [46, 53, 58, 62], [0, 1, 2, 3], 0.72],
    [116, [43, 50, 55, 58], [0, 1, 2, 3], 0.74],
    [120, [45, 52, 57, 61], [0, 1, 2, 3], 0.76],
    [124, [50, 57, 62, 65], [0, 1, 2, 3], 0.68],
  ]
  for (const [start, notes, pat, vel] of titleBars) {
    placeArpPattern(arp, start, notes, pat, vel, 1.8)
  }

  placeDrums(drums, [
    [0, 'timpani', 0.82, 38], [4, 'war', 0.65], [6, 'soft', 0.45],
    [8, 'timpani', 0.76, 36], [12, 'war', 0.62], [14, 'soft', 0.45],
    [16, 'timpani', 0.8, 34], [20, 'war', 0.65], [22, 'soft', 0.48],
    [24, 'timpani', 0.76, 36], [28, 'timpani', 0.86, 33], [30, 'war', 0.72], [31, 'soft', 0.55],
    [32, 'timpani', 0.88, 38], [36, 'war', 0.72], [38, 'soft', 0.5],
    [40, 'timpani', 0.84, 41], [44, 'war', 0.7], [46, 'soft', 0.5],
    [48, 'timpani', 0.86, 43], [52, 'war', 0.74], [54, 'soft', 0.52],
    [56, 'timpani', 0.9, 33], [60, 'war', 0.78], [62, 'soft', 0.5],
    [64, 'timpani', 0.52, 34],
    [72, 'timpani', 0.52, 41],
    [80, 'timpani', 0.62, 43], [84, 'soft', 0.45],
    [88, 'timpani', 0.74, 33], [90, 'soft', 0.55], [92, 'war', 0.72], [93, 'soft', 0.6], [94, 'war', 0.82], [95, 'war', 0.9],
    [96, 'timpani', 0.96, 38], [98, 'soft', 0.52], [100, 'war', 0.84], [102, 'soft', 0.58],
    [104, 'timpani', 0.92, 36], [106, 'soft', 0.52], [108, 'war', 0.82], [110, 'soft', 0.58],
    [112, 'timpani', 0.9, 34], [114, 'soft', 0.55], [116, 'timpani', 0.92, 31], [118, 'war', 0.78],
    [120, 'timpani', 0.94, 33], [122, 'war', 0.8], [124, 'timpani', 0.96, 38], [126, 'soft', 0.48],
  ])

  return {
    stepMs: 240,
    length,
    leadStyle: 'horn',
    padCutoff: 960,
    lead,
    counter,
    arp,
    bass,
    chords,
    drums,
  }
}

const buildGameTrack = (): TrackScore => {
  const length = 128
  const lead = makeTrackArray<NoteSpec>(length)
  const counter = makeTrackArray<NoteSpec>(length)
  const arp = makeTrackArray<NoteSpec>(length)
  const bass = makeTrackArray<NoteSpec>(length)
  const chords = makeTrackArray<ChordSpec>(length)
  const drums = makeTrackArray<DrumHit>(length)

  placeChords(chords, [
    [0, [52, 55, 59], 8, 0.36],
    [8, [50, 54, 57], 8, 0.34],
    [16, [48, 52, 55], 8, 0.36],
    [24, [47, 50, 54, 57], 8, 0.34],
    [32, [52, 55, 59], 8, 0.4],
    [40, [55, 59, 62], 8, 0.42],
    [48, [52, 57, 60], 8, 0.4],
    [56, [50, 54, 57], 4, 0.38],
    [60, [47, 50, 54], 4, 0.36],
    [64, [50, 55, 59], 8, 0.42],
    [72, [50, 54, 57], 8, 0.4],
    [80, [48, 52, 57], 8, 0.4],
    [88, [52, 55, 59], 4, 0.38],
    [92, [50, 54, 57], 4, 0.38],
    [96, [48, 52, 55], 8, 0.42],
    [104, [50, 54, 57], 8, 0.42],
    [112, [52, 55, 59], 4, 0.4],
    [116, [48, 52, 57], 4, 0.4],
    [120, [47, 50, 54], 4, 0.38],
    [124, [52, 55, 59], 4, 0.36],
  ])

  placeNotes(bass, [
    [0, 40, 8, 0.64],
    [8, 38, 8, 0.62],
    [16, 36, 8, 0.64],
    [24, 35, 8, 0.6],
    [32, 40, 8, 0.68],
    [40, 43, 8, 0.68],
    [48, 45, 8, 0.66],
    [56, 38, 4, 0.64], [60, 35, 4, 0.62],
    [64, 43, 8, 0.68],
    [72, 38, 8, 0.66],
    [80, 45, 8, 0.66],
    [88, 40, 4, 0.64], [92, 38, 4, 0.62],
    [96, 36, 8, 0.68],
    [104, 38, 8, 0.68],
    [112, 40, 4, 0.66], [116, 45, 4, 0.64],
    [120, 35, 4, 0.64], [124, 40, 4, 0.62],
  ])

  placeNotes(lead, [
    [0, 64, 2, 0.74], [2, 67, 2, 0.72], [4, 71, 3, 0.8], [7, 69, 1, 0.66],
    [8, 66, 2, 0.74], [10, 69, 2, 0.76], [12, 62, 4, 0.72],
    [16, 64, 2, 0.74], [18, 67, 2, 0.78], [20, 72, 3, 0.82], [23, 71, 1, 0.68],
    [24, 69, 2, 0.76], [26, 66, 2, 0.72], [28, 71, 4, 0.74],
    [32, 64, 2, 0.62], [36, 67, 2, 0.6],
    [40, 67, 2, 0.62], [44, 71, 2, 0.6],
    [48, 69, 2, 0.62], [52, 64, 2, 0.58],
    [56, 66, 2, 0.62], [60, 62, 2, 0.58],
    [64, 67, 2, 0.72], [66, 71, 2, 0.74], [68, 74, 4, 0.78],
    [72, 74, 2, 0.74], [74, 71, 2, 0.7], [76, 69, 4, 0.72],
    [80, 69, 2, 0.72], [82, 72, 2, 0.76], [84, 71, 2, 0.74], [86, 69, 2, 0.7],
    [88, 67, 4, 0.72], [92, 66, 4, 0.7],
    [96, 64, 2, 0.74], [98, 67, 2, 0.76], [100, 72, 4, 0.78],
    [104, 74, 2, 0.76], [106, 71, 2, 0.74], [108, 69, 4, 0.74],
    [112, 67, 2, 0.72], [114, 64, 2, 0.7], [116, 69, 2, 0.74], [118, 67, 2, 0.7],
    [120, 66, 2, 0.72], [122, 62, 2, 0.68], [124, 64, 4, 0.7],
  ])

  placeNotes(counter, [
    [12, 74, 4, 0.42],
    [28, 74, 4, 0.44],
    [32, 71, 3, 0.76], [35, 74, 1, 0.68], [36, 76, 4, 0.82],
    [40, 74, 2, 0.76], [42, 71, 2, 0.72], [44, 67, 4, 0.74],
    [48, 69, 2, 0.74], [50, 72, 2, 0.78], [52, 71, 2, 0.74], [54, 69, 2, 0.7],
    [56, 66, 4, 0.72], [60, 71, 4, 0.68],
    [68, 79, 4, 0.56],
    [76, 74, 4, 0.54],
    [84, 76, 2, 0.58], [86, 74, 2, 0.54],
    [88, 71, 4, 0.56], [92, 69, 4, 0.52],
    [100, 76, 4, 0.68],
    [108, 74, 2, 0.68], [110, 71, 2, 0.64],
    [112, 76, 2, 0.7], [114, 74, 2, 0.66], [116, 72, 2, 0.68], [118, 71, 2, 0.64],
    [120, 69, 4, 0.66], [124, 71, 4, 0.6],
  ])

  const pastoralArp = [0, 1, 2, 1, 3, 2, 1, null]
  const flowingArp = [0, 1, 2, 3, 2, 1, 2, 1]
  const gameBars: Array<[number, number[], Array<number | null>, number]> = [
    [0, [52, 59, 64, 67], pastoralArp, 0.52],
    [8, [50, 57, 62, 66], pastoralArp, 0.5],
    [16, [48, 55, 60, 64], pastoralArp, 0.52],
    [24, [47, 54, 59, 62], pastoralArp, 0.48],
    [32, [52, 59, 64, 67], flowingArp, 0.54],
    [40, [55, 59, 62, 67], flowingArp, 0.54],
    [48, [52, 57, 60, 64], flowingArp, 0.52],
    [56, [50, 57, 62, 66], [0, 1, 2, 1], 0.5],
    [60, [47, 54, 59, 62], [0, 1, 2, 1], 0.48],
    [64, [50, 55, 59, 62], pastoralArp, 0.54],
    [72, [50, 54, 57, 62], pastoralArp, 0.52],
    [80, [48, 52, 57, 60], pastoralArp, 0.52],
    [88, [52, 55, 59, 64], [0, 1, 2, 1], 0.5],
    [92, [50, 54, 57, 62], [0, 1, 2, 1], 0.5],
    [96, [48, 55, 60, 64], flowingArp, 0.54],
    [104, [50, 57, 62, 66], flowingArp, 0.54],
    [112, [52, 59, 64, 67], [0, 1, 2, 3], 0.52],
    [116, [48, 52, 57, 60], [0, 1, 2, 3], 0.52],
    [120, [47, 54, 59, 62], [0, 1, 2, 1], 0.5],
    [124, [52, 59, 64, 67], [0, 1, 2, null], 0.46],
  ]
  for (const [start, notes, pat, vel] of gameBars) {
    placeArpPattern(arp, start, notes, pat, vel, 2.2)
  }

  placeDrums(drums, [
    [0, 'soft', 0.36],
    [16, 'soft', 0.34],
    [32, 'soft', 0.4], [38, 'soft', 0.24],
    [48, 'soft', 0.38], [54, 'soft', 0.24],
    [64, 'soft', 0.42], [70, 'soft', 0.26],
    [80, 'soft', 0.4], [88, 'soft', 0.32],
    [96, 'soft', 0.44], [102, 'soft', 0.26],
    [112, 'soft', 0.42], [120, 'soft', 0.34],
  ])

  return {
    stepMs: 340,
    length,
    leadStyle: 'lute',
    padCutoff: 700,
    lead,
    counter,
    arp,
    bass,
    chords,
    drums,
  }
}

const SCORES: Record<'title' | 'game', TrackScore> = {
  title: buildTitleTrack(),
  game: buildGameTrack(),
}

let masterBus: MasterBus | null = null
let currentTrack: MusicTrack = 'none'
let stepIndex = 0
let nextNoteTime = 0
let timerId: number | null = null
let musicEnabled = true

const createNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
  const sampleCount = Math.floor(ctx.sampleRate * 0.5)
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1
  }
  return buffer
}

const getMasterBus = (ctx: AudioContext): MasterBus => {
  if (masterBus && masterBus.ctx === ctx) return masterBus

  const dryIn = ctx.createGain()
  const wetIn = ctx.createGain()
  const masterFilter = ctx.createBiquadFilter()
  const compressor = ctx.createDynamicsCompressor()
  const masterGain = ctx.createGain()

  masterFilter.type = 'lowpass'
  masterFilter.frequency.value = 3800
  masterFilter.Q.value = 0.6

  compressor.threshold.value = -16
  compressor.knee.value = 18
  compressor.ratio.value = 3
  compressor.attack.value = 0.02
  compressor.release.value = 0.24

  masterGain.gain.value = 0.68

  const delayA = ctx.createDelay(1)
  const delayB = ctx.createDelay(1)
  const fbA = ctx.createGain()
  const fbB = ctx.createGain()
  const wetFilter = ctx.createBiquadFilter()
  const wetOut = ctx.createGain()

  delayA.delayTime.value = 0.19
  delayB.delayTime.value = 0.31
  fbA.gain.value = 0.22
  fbB.gain.value = 0.2
  wetFilter.type = 'lowpass'
  wetFilter.frequency.value = 1650
  wetOut.gain.value = 0.22

  wetIn.connect(delayA)
  wetIn.connect(delayB)
  delayA.connect(wetFilter)
  delayB.connect(wetFilter)
  delayA.connect(fbA)
  fbA.connect(delayB)
  delayB.connect(fbB)
  fbB.connect(delayA)
  wetFilter.connect(wetOut)

  dryIn.connect(masterFilter)
  wetOut.connect(masterFilter)
  masterFilter.connect(compressor)
  compressor.connect(masterGain)
  masterGain.connect(ctx.destination)

  masterBus = {
    ctx,
    dryIn,
    wetIn,
    masterGain,
    noiseBuffer: createNoiseBuffer(ctx),
  }
  return masterBus
}

const playHornLead = (
  bus: MasterBus,
  time: number,
  midi: number,
  duration: number,
  vel: number,
) => {
  const { ctx } = bus
  const freq = midiToFreq(midi)
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  const lfo = ctx.createOscillator()
  const lfoGain = ctx.createGain()

  filter.type = 'lowpass'
  filter.Q.value = 1.1
  filter.frequency.setValueAtTime(300, time)
  filter.frequency.linearRampToValueAtTime(1280, time + Math.min(0.16, duration * 0.35))
  filter.frequency.exponentialRampToValueAtTime(760, time + duration)

  const peak = 0.044 * vel
  env.gain.setValueAtTime(0.0001, time)
  env.gain.linearRampToValueAtTime(peak, time + 0.08)
  env.gain.setValueAtTime(peak * 0.88, time + Math.max(0.1, duration - 0.12))
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.14)

  lfo.type = 'sine'
  lfo.frequency.setValueAtTime(5.1, time)
  lfoGain.gain.setValueAtTime(0, time)
  lfoGain.gain.linearRampToValueAtTime(3.6, time + Math.min(0.32, duration * 0.6))
  lfo.connect(lfoGain)

  const voices: Array<{ type: OscillatorType; detune: number; ratio: number; gain: number }> = [
    { type: 'sawtooth', detune: -4.5, ratio: 1, gain: 0.55 },
    { type: 'sawtooth', detune: 4.5, ratio: 1, gain: 0.55 },
    { type: 'triangle', detune: 0, ratio: 0.5, gain: 0.38 },
  ]

  for (const v of voices) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = v.type
    osc.frequency.setValueAtTime(freq * v.ratio, time)
    osc.detune.setValueAtTime(v.detune, time)
    lfoGain.connect(osc.detune)
    g.gain.value = v.gain
    osc.connect(g)
    g.connect(filter)
    osc.start(time)
    osc.stop(time + duration + 0.18)
  }

  lfo.start(time)
  lfo.stop(time + duration + 0.18)

  filter.connect(env)
  env.connect(bus.dryIn)
  env.connect(bus.wetIn)
}

const playHarpPluck = (
  bus: MasterBus,
  time: number,
  midi: number,
  duration: number,
  vel: number,
  bright = 1,
) => {
  const { ctx } = bus
  const freq = midiToFreq(midi)
  const osc1 = ctx.createOscillator()
  const osc2 = ctx.createOscillator()
  const g2 = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()

  osc1.type = 'triangle'
  osc1.frequency.setValueAtTime(freq, time)
  osc2.type = 'sine'
  osc2.frequency.setValueAtTime(freq * 2, time)
  g2.gain.value = 0.24

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(2100 * bright, time)
  filter.frequency.exponentialRampToValueAtTime(580, time + Math.min(0.45, duration))

  const peak = 0.042 * vel
  env.gain.setValueAtTime(0.0001, time)
  env.gain.linearRampToValueAtTime(peak, time + 0.009)
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.12)

  osc1.connect(filter)
  osc2.connect(g2)
  g2.connect(filter)
  filter.connect(env)
  env.connect(bus.dryIn)
  env.connect(bus.wetIn)

  osc1.start(time)
  osc2.start(time)
  osc1.stop(time + duration + 0.16)
  osc2.stop(time + duration + 0.16)
}

const playFluteVoice = (
  bus: MasterBus,
  time: number,
  midi: number,
  duration: number,
  vel: number,
) => {
  const { ctx } = bus
  const freq = midiToFreq(midi)
  const osc1 = ctx.createOscillator()
  const osc2 = ctx.createOscillator()
  const g2 = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  const lfo = ctx.createOscillator()
  const lfoGain = ctx.createGain()

  osc1.type = 'sine'
  osc1.frequency.setValueAtTime(freq, time)
  osc2.type = 'triangle'
  osc2.frequency.setValueAtTime(freq, time)
  g2.gain.value = 0.26

  lfo.type = 'sine'
  lfo.frequency.setValueAtTime(5.4, time)
  lfoGain.gain.setValueAtTime(0, time)
  lfoGain.gain.linearRampToValueAtTime(4.2, time + Math.min(0.28, duration * 0.55))
  lfo.connect(lfoGain)
  lfoGain.connect(osc1.detune)
  lfoGain.connect(osc2.detune)

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(1850, time)

  const peak = 0.036 * vel
  env.gain.setValueAtTime(0.0001, time)
  env.gain.linearRampToValueAtTime(peak, time + 0.075)
  env.gain.setValueAtTime(peak * 0.86, time + Math.max(0.09, duration - 0.1))
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.16)

  const breath = ctx.createBufferSource()
  breath.buffer = bus.noiseBuffer
  const breathFilter = ctx.createBiquadFilter()
  const breathGain = ctx.createGain()
  breathFilter.type = 'bandpass'
  breathFilter.frequency.setValueAtTime(freq * 2.1, time)
  breathFilter.Q.value = 3.5
  breathGain.gain.setValueAtTime(0.0001, time)
  breathGain.gain.linearRampToValueAtTime(0.004 * vel, time + 0.03)
  breathGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11)
  breath.connect(breathFilter)
  breathFilter.connect(breathGain)
  breathGain.connect(bus.dryIn)

  osc1.connect(filter)
  osc2.connect(g2)
  g2.connect(filter)
  filter.connect(env)
  env.connect(bus.dryIn)
  env.connect(bus.wetIn)

  osc1.start(time)
  osc2.start(time)
  lfo.start(time)
  breath.start(time)
  osc1.stop(time + duration + 0.2)
  osc2.stop(time + duration + 0.2)
  lfo.stop(time + duration + 0.2)
  breath.stop(time + 0.14)
}

const playStringPad = (
  bus: MasterBus,
  time: number,
  notes: number[],
  duration: number,
  vel: number,
  cutoff: number,
) => {
  const { ctx } = bus
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(cutoff * 0.72, time)
  filter.frequency.linearRampToValueAtTime(cutoff, time + Math.min(0.55, duration * 0.4))
  filter.frequency.linearRampToValueAtTime(cutoff * 0.8, time + duration)

  const peak = (0.032 * vel) / Math.max(1, Math.sqrt(notes.length))
  env.gain.setValueAtTime(0.0001, time)
  env.gain.linearRampToValueAtTime(peak, time + Math.min(0.38, duration * 0.35))
  env.gain.setValueAtTime(peak * 0.9, time + Math.max(0.4, duration - 0.22))
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.42)

  for (const midi of notes) {
    const freq = midiToFreq(midi)
    const oscA = ctx.createOscillator()
    const oscB = ctx.createOscillator()
    oscA.type = 'sawtooth'
    oscB.type = 'triangle'
    oscA.frequency.setValueAtTime(freq, time)
    oscB.frequency.setValueAtTime(freq, time)
    oscA.detune.setValueAtTime(-6.5, time)
    oscB.detune.setValueAtTime(6.5, time)
    oscA.connect(filter)
    oscB.connect(filter)
    oscA.start(time)
    oscB.start(time)
    oscA.stop(time + duration + 0.46)
    oscB.stop(time + duration + 0.46)
  }

  filter.connect(env)
  env.connect(bus.dryIn)
  env.connect(bus.wetIn)
}

const playLowStringsBass = (
  bus: MasterBus,
  time: number,
  midi: number,
  duration: number,
  vel: number,
) => {
  const { ctx } = bus
  const freq = midiToFreq(midi)
  const osc1 = ctx.createOscillator()
  const osc2 = ctx.createOscillator()
  const g2 = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()

  osc1.type = 'sawtooth'
  osc1.frequency.setValueAtTime(freq, time)
  osc2.type = 'triangle'
  osc2.frequency.setValueAtTime(freq * 2, time)
  g2.gain.value = 0.28

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(290, time)
  filter.frequency.linearRampToValueAtTime(380, time + 0.18)
  filter.frequency.exponentialRampToValueAtTime(260, time + duration)

  const peak = 0.068 * vel
  env.gain.setValueAtTime(0.0001, time)
  env.gain.linearRampToValueAtTime(peak, time + 0.065)
  env.gain.setValueAtTime(peak * 0.85, time + Math.max(0.08, duration - 0.14))
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.18)

  osc1.connect(filter)
  osc2.connect(g2)
  g2.connect(filter)
  filter.connect(env)
  env.connect(bus.dryIn)

  osc1.start(time)
  osc2.start(time)
  osc1.stop(time + duration + 0.22)
  osc2.stop(time + duration + 0.22)
}

const playPercussion = (bus: MasterBus, time: number, hit: DrumHit) => {
  const { ctx } = bus

  if (hit.kind === 'timpani') {
    const freq = midiToFreq(hit.midi ?? 38)
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq * 1.18, time)
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.065)
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(0.115 * hit.vel, time + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.72)
    osc.connect(env)
    env.connect(bus.dryIn)
    env.connect(bus.wetIn)
    osc.start(time)
    osc.stop(time + 0.76)
    return
  }

  const isWar = hit.kind === 'war'
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(isWar ? 118 : 92, time)
  osc.frequency.exponentialRampToValueAtTime(isWar ? 40 : 48, time + (isWar ? 0.24 : 0.16))

  env.gain.setValueAtTime(0.0001, time)
  env.gain.linearRampToValueAtTime((isWar ? 0.105 : 0.062) * hit.vel, time + 0.008)
  env.gain.exponentialRampToValueAtTime(0.0001, time + (isWar ? 0.28 : 0.19))

  osc.connect(env)
  env.connect(bus.dryIn)
  osc.start(time)
  osc.stop(time + 0.32)

  if (isWar) {
    const noise = ctx.createBufferSource()
    noise.buffer = bus.noiseBuffer
    const nf = ctx.createBiquadFilter()
    const ng = ctx.createGain()
    nf.type = 'lowpass'
    nf.frequency.setValueAtTime(320, time)
    ng.gain.setValueAtTime(0.0001, time)
    ng.gain.linearRampToValueAtTime(0.032 * hit.vel, time + 0.006)
    ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.1)
    noise.connect(nf)
    nf.connect(ng)
    ng.connect(bus.dryIn)
    noise.start(time)
    noise.stop(time + 0.12)
  }
}

const scheduleStep = (bus: MasterBus, score: TrackScore, idx: number, time: number) => {
  const stepSec = score.stepMs / 1000

  const chord = score.chords[idx]
  if (chord) {
    playStringPad(bus, time, chord.notes, chord.steps * stepSec, chord.vel, score.padCutoff)
  }

  const bassNote = score.bass[idx]
  if (bassNote) {
    playLowStringsBass(bus, time, bassNote.midi, bassNote.steps * stepSec, bassNote.vel)
  }

  const arpNote = score.arp[idx]
  if (arpNote) {
    playHarpPluck(
      bus,
      time,
      arpNote.midi,
      arpNote.steps * stepSec,
      arpNote.vel * 0.65,
      score.leadStyle === 'horn' ? 1.05 : 0.88,
    )
  }

  const leadNote = score.lead[idx]
  if (leadNote) {
    if (score.leadStyle === 'horn') {
      playHornLead(bus, time, leadNote.midi, leadNote.steps * stepSec, leadNote.vel)
    } else {
      playHarpPluck(bus, time, leadNote.midi, leadNote.steps * stepSec * 1.15, leadNote.vel, 1.15)
    }
  }

  const counterNote = score.counter[idx]
  if (counterNote) {
    playFluteVoice(bus, time, counterNote.midi, counterNote.steps * stepSec, counterNote.vel)
  }

  const drum = score.drums[idx]
  if (drum) {
    playPercussion(bus, time, drum)
  }
}

const schedulerTick = () => {
  if (currentTrack === 'none' || !musicEnabled || isSfxMuted()) return
  const ctx = getSharedAudioContext()
  if (!ctx || ctx.state !== 'running') return

  const bus = getMasterBus(ctx)
  const score = SCORES[currentTrack]
  const stepSec = score.stepMs / 1000
  const lookAhead = 0.14

  if (nextNoteTime < ctx.currentTime - 0.1) {
    nextNoteTime = ctx.currentTime + 0.04
  }

  while (nextNoteTime < ctx.currentTime + lookAhead) {
    scheduleStep(bus, score, stepIndex, nextNoteTime)
    stepIndex = (stepIndex + 1) % score.length
    nextNoteTime += stepSec
  }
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
  nextNoteTime = 0
  stopTimer()
  if (track === 'none') return
  const ctx = getSharedAudioContext()
  if (ctx) {
    nextNoteTime = ctx.currentTime + 0.06
  }
  timerId = window.setInterval(schedulerTick, 45)
}

export const setMusicEnabled = (enabled: boolean) => {
  musicEnabled = enabled
  const ctx = getSharedAudioContext()
  if (ctx && masterBus && masterBus.ctx === ctx) {
    masterBus.masterGain.gain.setTargetAtTime(enabled ? 0.68 : 0.0001, ctx.currentTime, 0.06)
  }
}

export const unlockMusicAudio = () => {
  const ctx = getSharedAudioContext()
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume()
  }
}
