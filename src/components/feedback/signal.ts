// Require at least 80 ms of signal across 20 ms windows, ignoring DC and isolated clicks.
export function hasSignal(samples: Float32Array, rate: number, minFrames = 4) {
  const size = Math.max(1, Math.round(rate / 50))
  let frames = 0
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0,
      power = 0
    for (let j = i; j < i + size; j++) {
      const x = samples[j]
      sum += x
      power += x * x
    }
    if (power / size - (sum / size) ** 2 >= 0.000001 && ++frames >= minFrames)
      return true
  }
  return false
}
