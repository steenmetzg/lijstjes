// Gebruik meten (F39): anoniem tellen met GoatCounter, zonder cookies en zonder script van GoatCounter.
// Alleen de naam van de telling gaat weg, nooit wat je invult. De werking komt uit pwa-basis; Lijstjes gebruikt
// hetzelfde GoatCounter-account als WoonWerk en Timer, en elke telling begint met "lijstjes-" (de testversie met
// "lijstjes-test-").
import { type MetenOpties, startMeten as startMetenBasis } from 'pwa-basis'
import { IS_TEST, KEY_PREFIX } from './storageKey'

export const METEN: MetenOpties = { app: 'lijstjes', naam: 'Lijstjes', test: IS_TEST, voorvoegsel: KEY_PREFIX }

/** Onthoudt dat de installatie op een iPhone of iPad al geteld is (de sleutel staat in pwa-basis). */
export const IOS_INSTALLATIE_KEY = `${KEY_PREFIX}installatie-geteld`

/** Eén keer bij het openen van de app: telt de start. Een installatie telt apart, bij de installatievraag (pwa-basis). */
export function startMeten() {
  startMetenBasis(METEN)
}
