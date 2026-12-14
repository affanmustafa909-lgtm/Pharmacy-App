import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildTrackingSteps,
  isPositiveRiderAssignmentLabel,
} from './trackSteps.js'

test('waiting/declined assignment labels are not positive', () => {
  assert.equal(isPositiveRiderAssignmentLabel('Waiting for rider assignment'), false)
  assert.equal(isPositiveRiderAssignmentLabel('Rider declined assignment'), false)
  assert.equal(isPositiveRiderAssignmentLabel('Rider assigned'), true)
  assert.equal(isPositiveRiderAssignmentLabel('Rider reassigned'), true)
})

test('delivered status completes the Delivered step', () => {
  const steps = buildTrackingSteps('delivered', 'assigned', [
    { label: 'Rider assigned', at: '2026-12-01T10:00:00.000Z' },
    { label: 'Picked up medicine from pharmacy', at: '2026-12-01T10:20:00.000Z' },
    { label: 'Delivered to customer', at: '2026-12-01T10:40:00.000Z' },
  ], '2026-12-01T09:00:00.000Z', '2026-12-01T10:40:00.000Z')
  assert.equal(steps.find((s) => s.id === 'delivered')?.completed, true)
  assert.equal(steps.find((s) => s.id === 'on_way')?.completed, true)
  assert.ok(steps.find((s) => s.id === 'on_way')?.timeLabel)
})

test('waiting activity does not mark rider assigned when API says unassigned', () => {
  const steps = buildTrackingSteps('placed', 'unassigned', [
    { label: 'Waiting for rider assignment', at: '2026-12-01T09:01:00.000Z' },
  ], '2026-12-01T09:00:00.000Z', null)
  assert.equal(steps.find((s) => s.id === 'assigned')?.completed, false)
  assert.equal(steps.find((s) => s.id === 'confirmed')?.completed, false)
  assert.match(steps.find((s) => s.id === 'assigned')?.title || '', /Waiting/)
})

test('assigned placed order does not auto-complete confirmed', () => {
  const steps = buildTrackingSteps('placed', 'assigned', [
    { label: 'Rider assigned', at: '2026-12-01T09:05:00.000Z' },
  ], '2026-12-01T09:00:00.000Z', null)
  assert.equal(steps.find((s) => s.id === 'assigned')?.completed, true)
  assert.equal(steps.find((s) => s.id === 'confirmed')?.completed, false)
})
