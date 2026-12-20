// Een heel kleine IndexedDB in het geheugen voor de tests (jsdom heeft er geen). pwa-basis onthoudt de backupmap in
// IndexedDB; een nagebootste map met functies kan niet in een echte (die kopieert), hier wordt hij gewoon bewaard.
// Alleen wat pwa-basis gebruikt: open, createObjectStore, transaction, objectStore, get en put.

type Request = { result?: unknown; error: unknown; onsuccess?: () => void; onerror?: () => void }

/** Alle databases: naam → store → sleutel → waarde. */
export const databases = new Map<string, Map<string, Map<unknown, unknown>>>()

/** De onthouden backupmap van Lijstjes (zoals pwa-basis hem bewaart), of `null`. */
export function bewaardeMap(db = 'lijstjes-backupmap'): unknown {
  return databases.get(db)?.get('instellingen')?.get('backupmap') ?? null
}

/** Zet een backupmap klaar, alsof hij eerder gekozen is. */
export function zetMap(handle: unknown, db = 'lijstjes-backupmap') {
  if (!databases.has(db)) databases.set(db, new Map([['instellingen', new Map()]]))
  databases.get(db)!.get('instellingen')!.set('backupmap', handle)
}

function later(f: () => void) {
  queueMicrotask(f)
}

function database(name: string) {
  const stores = databases.get(name)!
  return {
    createObjectStore(store: string) {
      if (!stores.has(store)) stores.set(store, new Map())
    },
    transaction(store: string) {
      const tx: { error: unknown; oncomplete?: () => void; onerror?: () => void; objectStore: (s: string) => unknown } = {
        error: null,
        objectStore: () => ({
          get(key: unknown) {
            const r: Request = { error: null }
            later(() => {
              r.result = stores.get(store)?.get(key)
              r.onsuccess?.()
            })
            return r
          },
          put(value: unknown, key: unknown) {
            const r: Request = { error: null }
            later(() => {
              stores.get(store)!.set(key, value)
              r.onsuccess?.()
              later(() => tx.oncomplete?.())
            })
            return r
          },
        }),
      }
      return tx
    },
  }
}

export const indexedDbInGeheugen = {
  open(name: string) {
    const r: Request & { onupgradeneeded?: () => void } = { error: null }
    later(() => {
      const nieuw = !databases.has(name)
      if (nieuw) databases.set(name, new Map())
      r.result = database(name)
      if (nieuw) r.onupgradeneeded?.()
      r.onsuccess?.()
    })
    return r
  },
}
