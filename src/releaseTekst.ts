import type { ReleaseTeksten } from 'pwa-basis'

/**
 * De teksten bij de melding "Nieuwe versie geïnstalleerd" (F45), zoals in Timer (de werking komt uit pwa-basis).
 *
 * - `releases`: één tekst per release (x.y, bijv. "1.11"). Die zie je één keer, bij de eerste versie van die release
 *   die je opent. Sla je releases over, dan zie je de teksten van alle releases die je miste, de nieuwste eerst.
 * - `versies`: eventueel een extra tekst per versie (x.y.z, bijv. "1.11.3"), niet verplicht. Die zie je alleen als je
 *   precies die versie opent.
 * Geen tekst (of een lege tekst ''), dan komt er geen melding.
 *
 * Een icoon in de tekst zet je tussen blokhaken:
 *   [schuifjes]  de knop met schuifjes (naam en kenmerken van een lijstje)
 *   [kalender]   het kalendertje
 *   [klok]       het klokje
 *   [microfoon]  de microfoon
 *   [prullenbak] het prullenbakje
 */
export const RELEASE_TEKSTEN: ReleaseTeksten = {
  releases: {
    // Lijstjes gebruikt de gedeelde code uit pwa-basis; voor de gebruiker verandert er niets: geen eigen tekst.
    '1.11': '',
    '1.10':
      'Nieuw: Automatische backup. Lijstjes maakt dan elke dag vanzelf een backup, in je Google Drive of op je telefoon. Zet het aan in Instellingen en backup (het tandwieltje op Mijn lijstjes).',
    '1.9':
      'Nieuw bij [schuifjes] Synchroniseren of delen: met Google, automatisch komen items met een tijd vanzelf in Google Agenda en items zonder tijd in Google Tasks, of het hele lijstje in een eigen lijst in Google Tasks. Of zet items zelf in je agenda, of houd ze alleen in Lijstjes.',
    '1.8':
      'Op een lijstje met kenmerken schuift het kaartje van een item nu open in het lijstje zelf, ook voor een nieuw item. Elk veld heeft een kruisje om het leeg te maken.',
    '1.7': 'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
  },
  versies: {
    '1.10.2': 'De automatische backup maakt in Google Drive niet meer een tweede map Lijstjes backups aan.',
    '1.10.1': 'De automatische backup wordt alleen nog gemaakt als er sinds de vorige iets is veranderd.',
    '1.9.5':
      'Je kan nu per lijstje het scherm aan houden, handig in de winkel. Zet het aan met de schuifjes [schuifjes] van het lijstje.',
    '1.9.3': 'Backup maken werkt weer. Lukt opslaan in je backupmap niet, dan komt de backup in Downloads.',
    '1.9.2':
      'Op een lijstje met datums kun je items zonder datum nu verslepen. Ze blijven onder de items met een datum.',
    '1.8.6':
      'De naam van een lijstje mag nu 50 tekens lang zijn. De rondjes en knoppen op Mijn lijstjes staan dichter bij elkaar.',
    '1.8.3':
      'Op Mijn lijstjes staat naast het blauwe rondje nu een rood rondje met het aantal verlopen items. Samen zijn ze het aantal open items.',
    '1.8.2': 'In het opengeschoven kaartje van een item kun je het item nu ook afvinken met het rondje.',
    '1.7.12':
      'Alle of de afgevinkte items weggooien kun je nu 10 seconden ongedaan maken. Op een lijstje met kenmerken opent het invoervak meteen als je in de invoerregel tikt of de [microfoon] gebruikt.',
  },
}
