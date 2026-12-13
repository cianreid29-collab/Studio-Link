import test from 'node:test'
import assert from 'node:assert/strict'
import { canAct, resolveRole } from '../electron/edition.js'

test('Le rôle distribué est fixé par le paquet, même si des arguments le contredisent', () => {
  assert.equal(resolveRole(true, 'student', ['--role=teacher']), 'student')
  assert.equal(resolveRole(true, 'teacher', ['--role=student']), 'teacher')
  for (const bad of [undefined, 'admin', 'Teacher', false]) {
    assert.throws(() => resolveRole(true, bad, ['--role=teacher']), /invalide/)
  }
})

test('Un lancement des sources exige exactement une édition reconnue', () => {
  for (const role of ['student', 'teacher'])
    assert.equal(resolveRole(false, undefined, ['.', '--role=' + role]), role)
  for (const args of [[], ['--role=teacher', '--role=student'], ['--role=']]) {
    assert.throws(() => resolveRole(false, 'teacher', args), /invalide/)
  }
})

test('Le rafraîchissement, l’oubli des associations et la sortie sont communs aux deux éditions', () => {
  for (const role of ['student', 'teacher'] as const) {
    for (const command of ['leave', 'unpair', 'support', 'refresh'] as const)
      assert.ok(canAct(role, command))
    for (const command of [
      'host',
      'volume',
      'requestSupport',
      'mobile',
      'seen',
      'rotate',
      'decide',
      'remove',
      'focus',
    ] as const) {
      assert.equal(canAct(role, command), role === 'teacher')
    }
    for (const command of [
      'help',
      'decline',
      'expand',
      'picker',
      'screens',
      'write',
      'install',
      'quickInstall',
      'join',
      'agent',
      'forget',
      'screenReady',
      'screenOff',
      'stop',
      'share',
      'live',
    ] as const) {
      assert.equal(canAct(role, command), role === 'student')
    }
  }
})
