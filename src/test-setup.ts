import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, vi } from 'vitest'
import { cloud } from './data/cloud'
import type { fakeCloud } from './test/fakeCloud'
import { cleanup } from '@testing-library/react'
afterEach(cleanup)

// the app talks to a fake account server in tests, already signed in
vi.mock('./data/cloud', async () => {
  const { fakeCloud } = await import('./test/fakeCloud')
  return { cloud: fakeCloud({ user: { id: 'test-user', email: 'test@example.com', username: 'tester' } }) }
})

// every test starts signed in to an empty account
beforeEach(() => {
  const fc = cloud as unknown as ReturnType<typeof fakeCloud>
  fc.server.reset()
  fc.server.setUser({ id: 'test-user', email: 'test@example.com', username: 'tester' })
})
