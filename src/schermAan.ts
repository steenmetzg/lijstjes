// Scherm aan houden (F54): zolang een lijstje met deze schakelaar open en in beeld is, gaat het scherm niet uit.
// Met de Screen Wake Lock API; de telefoon laat de wake lock zelf los als de app uit beeld gaat, dus bij
// terugkomen vraagt Lijstjes hem opnieuw.

import { useEffect } from 'react'

/** Kan dit toestel het scherm aan houden? */
export function schermAanKan(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator
}

/** Houdt het scherm aan zolang `aan` waar is en de app in beeld is. */
export function useSchermAan(aan: boolean) {
  useEffect(() => {
    if (!aan || !schermAanKan()) return
    let lock: WakeLockSentinel | null = null
    let weg = false
    const vraag = async () => {
      if (weg || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        const l = await navigator.wakeLock.request('screen')
        if (weg) void l.release()
        else lock = l
      } catch {
        // Bijv. batterijbesparing: dan gaat het scherm gewoon uit zoals altijd.
      }
    }
    void vraag()
    document.addEventListener('visibilitychange', vraag)
    return () => {
      weg = true
      document.removeEventListener('visibilitychange', vraag)
      if (lock && !lock.released) void lock.release()
    }
  }, [aan])
}
