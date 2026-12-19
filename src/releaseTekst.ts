/**
 * De korte tekst bij de melding "Nieuwe versie geïnstalleerd" (F45), per versie, zoals in WoonWerk.
 *
 * Bij elke nieuwe versie komt hier een regel bij met de tekst die Greco kiest.
 * Geen tekst voor een versie (een lege tekst ''), dan toont de melding alleen de titel.
 *
 * Een icoon in de tekst zet je tussen blokhaken:
 *   [schuifjes]  de knop met schuifjes (naam en kenmerken van een lijstje)
 *   [kalender]   het kalendertje
 *   [klok]       het klokje
 *   [microfoon]  de microfoon
 *   [prullenbak] het prullenbakje
 */
export const RELEASE_TEKSTEN: Record<string, string> = {
  // Alleen gedeelde code uit pwa-basis, voor de gebruiker verandert er niets: geen eigen tekst.
  '1.11.2': '',
  '1.11.1': '',
  '1.11.0': '',
  '1.10.2': 'De automatische backup maakt in Google Drive niet meer een tweede map Lijstjes backups aan.',
  '1.10.1': 'De automatische backup wordt alleen nog gemaakt als er sinds de vorige iets is veranderd.',
  '1.10.0':
    'Nieuw: Automatische backup. Lijstjes maakt dan elke dag vanzelf een backup, in je Google Drive of op je telefoon. Zet het aan in Instellingen en backup (het tandwieltje op Mijn lijstjes).',
  // Alleen de gebruiksvoorwaarden op het web: geen eigen tekst.
  '1.9.6': '',
  '1.9.5':
    'Je kan nu per lijstje het scherm aan houden, handig in de winkel. Zet het aan met de schuifjes [schuifjes] van het lijstje.',
  // Alleen de privacyverklaring en de pagina Over Lijstjes voor de verificatie bij Google: geen eigen tekst.
  '1.9.4': '',
  '1.9.3': 'Backup maken werkt weer. Lukt opslaan in je backupmap niet, dan komt de backup in Downloads.',
  '1.9.2':
    'Op een lijstje met datums kun je items zonder datum nu verslepen. Ze blijven onder de items met een datum.',
  // Alleen Synchroniseren of delen scrolt nu, zodat Bewaren altijd te bereiken is: geen eigen tekst.
  '1.9.1': '',
  '1.9.0':
    'Nieuw bij [schuifjes] Synchroniseren of delen: met Google, automatisch komen items met een tijd vanzelf in Google Agenda en items zonder tijd in Google Tasks, of het hele lijstje in een eigen lijst in Google Tasks. Of zet items zelf in je agenda, of houd ze alleen in Lijstjes.',
  '1.8.6': 'De naam van een lijstje mag nu 50 tekens lang zijn. De rondjes en knoppen op Mijn lijstjes staan dichter bij elkaar.',
  // Alleen de rondjes en knoppen op Mijn lijstjes netjes uitgelijnd: geen eigen tekst.
  '1.8.5': '',
  // Alleen het rode rondje even groot als het blauwe: geen eigen tekst.
  '1.8.4': '',
  '1.8.3':
    'Op Mijn lijstjes staat naast het blauwe rondje nu een rood rondje met het aantal verlopen items. Samen zijn ze het aantal open items.',
  '1.8.2':
    'In het opengeschoven kaartje van een item kun je het item nu ook afvinken met het rondje.',
  '1.8.1':
    'Op een lijstje met kenmerken schuift het kaartje van een item nu open in het lijstje zelf, ook voor een nieuw item. Elk veld heeft een kruisje om het leeg te maken.',
  '1.8.0':
    'Op een lijstje met kenmerken schuift het kaartje van een item nu open in het lijstje zelf, ook voor een nieuw item. Aantal en Notitie hebben een kruisje om het veld leeg te maken.',
  '1.7.12':
    'Alle of de afgevinkte items weggooien kun je nu 10 seconden ongedaan maken. Op een lijstje met kenmerken opent het invoervak meteen als je in de invoerregel tikt of de [microfoon] gebruikt.',
  // Zelfde tekst als 1.7.5: wie die versie oversloeg, ziet alleen de melding van de nieuwste (F45).
  '1.7.11':
    'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
  '1.7.10':
    'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
  '1.7.9':
    'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
  '1.7.8':
    'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
  '1.7.7':
    'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
  '1.7.6':
    'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
  '1.7.5':
    'Je kan nu zelf bepalen welke informatie je wilt bijhouden in een Lijstje. Kies voor Datum, Tijd, Datum zonder jaar, Aantal en Notities.',
}
