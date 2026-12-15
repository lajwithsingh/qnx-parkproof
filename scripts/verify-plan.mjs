// Independent arithmetic check for the written example. No application imports or guest data.
// Run from the repository root with node scripts/verify-plan.mjs.
import assert from 'node:assert/strict'

const names = ['Charge', 'Cache', 'AppSync', 'History', 'Display', 'Telemetry']
// Hand-written delivery ledger for the successful paths, independent of any routing engine.
// A future delivery belongs to the runner once a service queues it in its reply.
const fastR1 = [
  [1, 'Charge', 'charge_done'], [1, 'Cache', 'charge_done'],
  [1, 'AppSync', 'charge_done'], [2, 'History', 'charge_done']
]
const slowR1 = [
  [1, 'Charge', 'charge_done'], [1, 'AppSync', 'charge_done'],
  [2, 'Cache', 'charge_done'], [2, 'Charge', 'receipt'], [2, 'History', 'charge_done']
]
const refreshR2 = [
  [3, 'AppSync', 'refresh'], [3, 'Cache', 'refresh'], [5, 'AppSync', 'result'],
  [7, 'History', 'result'], [9, 'Display', 'result'], [10, 'Telemetry', 'result']
]
function readiness(r1, r2) {
  const events = r1.concat(r2)
  return names.map(name => Math.max(...events.filter(e => e[1] === name).map(e => e[0])))
}
const fast = readiness(fastR1, refreshR2)
const slow = readiness(slowR1, refreshR2)
assert.deepEqual(fast, [1, 3, 5, 7, 9, 10])
assert.deepEqual(slow, [2, 3, 5, 7, 9, 10])
const planned = [1, 3, 5, 7, 9, 11]
const extended = [2, 4, 6, 8, 10, 12]
const faults = [[], ...names.map(n => [n])]
for (const [i, a] of names.entries()) {
  for (const b of names.slice(i + 1)) faults.push([a, b])
}
assert.equal(faults.length, 22)
const ticks = d => Array.from({length: d}, (_, i) => i + 1)
const legal = (off, ready) => off.every((t, i) => t >= ready[i])

function traces(off, samples) {
  return faults.map(stuck => samples.map(t =>
    names.filter((name, i) => off[i] > t || stuck.includes(name)).length
  ))
}

function audit(off, samples) {
  const rows = traces(off, samples)
  const lost = []
  let unique = 0
  for (let i = 0; i < samples.length; i++) {
    const counts = new Map()
    for (const row of rows) {
      const key = row.toSpliced(i, 1).join(',')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    if (counts.size < faults.length) lost.push(samples[i])
    unique += [...counts.values()].filter(n => n === 1).length
  }
  return {unique, total: faults.length * samples.length, ambiguousWhenMissing: lost}
}

function check(label, off, samples, expected, missing) {
  const result = audit(off, samples)
  assert.equal(result.unique, expected)
  assert.deepEqual(result.ambiguousWhenMissing, missing)
  console.log(label, result)
}

assert(legal(planned, fast))
assert(!legal(planned, slow))
assert(legal(extended, slow))
const delayedR2 = refreshR2.with(4, [10, 'Display', 'result'])
assert(!legal(planned, readiness(fastR1, delayedR2)))
check('Slow immediate', slow, ticks(12), 244, [2, 9])
check('Fast immediate', fast, ticks(12), 254, [9])
check('Fast planned', planned, ticks(12), 264, [])
check('Slow planned', extended, ticks(13), 286, [])
check('Fast immediate with a second acquisition at 9', fast, ticks(11).toSpliced(9, 0, 9), 264, [])
check('Display applied late', planned.with(4, 10), ticks(12), 254, [10])
check('Extending time alone', fast, ticks(13), 276, [9])
assert.equal(new Set(traces(planned, ticks(12)).map(row => row.join(','))).size, 22)

function survivors(off, hiddenTick) {
  const matrix = traces(off, ticks(12).filter(t => t !== hiddenTick))
  const target = faults.findIndex(pair => pair.join() === 'Cache,Display')
  return faults.filter((_, i) => matrix[i].join() === matrix[target].join())
}
assert.deepEqual(survivors(fast, 9), [['Cache', 'Display'], ['Cache', 'Telemetry']])
assert.deepEqual(survivors(slow, 9), survivors(fast, 9))
assert.deepEqual(survivors(planned, 9), [['Cache', 'Display']])
const tick10 = traces(planned, [10])
assert.deepEqual(survivors(fast, 9).map(pair => tick10[faults.indexOf(pair)][0]), [3, 2])
assert.deepEqual(survivors(planned.with(4, 10), 10), survivors(fast, 9))
assert.deepEqual(traces(planned, ticks(12))[0], [5,5,4,4,3,3,2,2,1,1,0,0])

// Identical loads allow relabeling. A simultaneous pair always has identical singleton traces.
// Check all strictly increasing tick sets by comparing the full 22 traces pairwise.
function* schedules(start, deadline, prefix = []) {
  if (prefix.length === names.length) {
    yield prefix
    return
  }
  const last = deadline - (names.length - prefix.length - 1)
  for (let t = start; t <= last; t++) yield* schedules(t + 1, deadline, [...prefix, t])
}

function robust(rows) {
  for (const [i, a] of rows.entries()) {
    for (const b of rows.slice(i + 1)) {
      if (a.filter((value, k) => value !== b[k]).length < 2) return false
    }
  }
  return true
}

for (const [start, deadline, count, expected] of [
  [1, 11, 462, []], [1, 12, 924, [planned]],
  [2, 12, 462, []], [2, 13, 924, [extended]]
]) {
  const options = [...schedules(start, deadline)]
  const passing = options.filter(off => robust(traces(off, ticks(deadline))))
  assert.equal(options.length, count)
  assert.deepEqual(passing, expected)
  console.log({start, deadline, examined: count, passing})
}
console.log('Plan arithmetic verified against the example delivery ledger. No application or QNX execution tested.')
