import { describe, expect, it } from 'vitest'
import { afterLogin, afterRestore, afterVerify, hidden, prepared } from '../src/renderer/src/store/privacy'

describe('renderer privacy model', () => {
  it('reveals an unauthenticated screen (activation, company choice, login) without a gate', () => {
    expect(prepared(3, false)).toEqual({ revision: 3, concealed: false })
  })

  it('always requires the password before revealing an authenticated workspace', () => {
    expect(prepared(3, true)).toEqual({ revision: 3, concealed: true })
  })

  it('conceals immediately on hide', () => {
    expect(hidden(4)).toEqual({ revision: 4, concealed: true })
  })

  it('a fresh login satisfies the password', () => {
    expect(afterLogin({ revision: 5, concealed: true }, 5)).toEqual({ revision: 5, concealed: false })
  })

  it('a login that started before a hide stays concealed when it completes', () => {
    expect(afterLogin({ revision: 6, concealed: true }, 5).concealed).toBe(true)
  })

  it('a remembered session never bypasses the password', () => {
    expect(afterRestore({ revision: 2, concealed: false }).concealed).toBe(true)
  })

  it('a password check only unlocks for the revision it was submitted in', () => {
    expect(afterVerify({ revision: 7, concealed: true }, 7).concealed).toBe(false)
    expect(afterVerify({ revision: 8, concealed: true }, 7).concealed).toBe(true)
  })
})
