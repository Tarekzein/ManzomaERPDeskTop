/**
 * Tiny synthesized sound effects (no audio files, no network). The AudioContext
 * is only created after a user gesture, and only when sound is enabled.
 */
type Effect = 'x' | 'o' | 'win' | 'lose' | 'draw'

let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
  return context
}

function tone(ctx: AudioContext, frequency: number, start: number, duration: number, type: OscillatorType = 'triangle', volume = 0.08): void {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + start)
  gain.gain.setValueAtTime(0, ctx.currentTime + start)
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + start + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration)
  osc.connect(gain).connect(ctx.destination)
  osc.start(ctx.currentTime + start)
  osc.stop(ctx.currentTime + start + duration + 0.02)
}

export function playEffect(effect: Effect, enabled: boolean): void {
  if (!enabled) return
  const ctx = audio()
  if (!ctx) return
  switch (effect) {
    case 'x': tone(ctx, 660, 0, 0.12); break
    case 'o': tone(ctx, 440, 0, 0.12); break
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(ctx, f, i * 0.09, 0.18, 'square', 0.05)); break
    case 'lose': [392, 330, 262].forEach((f, i) => tone(ctx, f, i * 0.12, 0.2, 'sawtooth', 0.04)); break
    case 'draw': [440, 440].forEach((f, i) => tone(ctx, f, i * 0.14, 0.12)); break
  }
}
