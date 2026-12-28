import assert from 'node:assert/strict'
import { hasSignal } from '../src/components/feedback/signal'
for (const rate of [16000, 44100, 48000]) {
  const samples = new Float32Array(rate)
  assert.equal(hasSignal(samples, rate), false)
  samples.fill(0.03)
  samples[12] = 1
  assert.equal(hasSignal(samples, rate), false)
  const wave = samples.map((_, i) => Math.sin((i * 2 * Math.PI * 220) / rate))
  assert.equal(
    hasSignal(
      wave.map((x) => x * 0.0001),
      rate,
    ),
    false,
  )
  assert.equal(
    hasSignal(
      wave.map((x) => x * 0.005),
      rate,
    ),
    true,
  )
}
