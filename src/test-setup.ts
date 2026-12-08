import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
afterEach(cleanup)

// the app talks to a fake account server in tests, already signed in
vi.mock('./data/cloud', async () => {
  const { fakeCloud } = await import('./test/fakeCloud')
  return { cloud: fakeCloud({ user: { id: 'test-user', email: 'test@example.com', username: 'tester' } }) }
})
