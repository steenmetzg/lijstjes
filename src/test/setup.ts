import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { databases, indexedDbInGeheugen } from './indexedDb'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

// IndexedDB (voor de onthouden backupmap van pwa-basis) in het geheugen; elke test begint zonder map.
;(globalThis as unknown as { indexedDB: unknown }).indexedDB = indexedDbInGeheugen
afterEach(() => databases.clear())
