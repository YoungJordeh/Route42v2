# Route42

Adaptief hardloopschema als web-app in één bestand: `index.html`. Gegevens blijven in de browser (localStorage).

Voor het icoon verwacht de pagina `R42_DEF.jpg` naast `index.html`. Dat bestand staat niet in deze repository.

## Rekenregels

- **Tempo's:** VDOT-formules van Daniels en Gilbert, uit je beste referentietijd van het afgelopen half jaar. Duurloop 62–70%, drempel 88%, interval 97,5%.
- **Verwachte eindtijd:** Riegel (exponent 1,06) tot en met de halve marathon; daarboven extra verval op basis van je weekvolume, omdat 1,06 voor recreatieve lopers te optimistisch is ([Vickers & Vertosick, 2016](https://bmcsportsscimedrehabil.biomedcentral.com/articles/10.1186/s13102-016-0052-y)).
- **Opbouw:** de lange duurloop groeit hooguit 10% (of 1,5 km) boven de langste van de vier weken ervoor. Aanleiding: [Frandsen e.a., 2025](https://pure.au.dk/portal/en/publications/how-much-running-is-too-much-identifying-high-risk-running-sessio/) vonden meer blessures bij sprongen boven 10% in één training.
- **Maximale hartslag:** 208 − 0,7 × leeftijd (Tanaka, 2001).
- **Vrije periodes:** op die dagen wordt niets ingepland. Vanaf 7, 14 en 28 dagen aaneen start de lange duurloop daarna op 90, 75 en 60% en staan de tempo's tijdelijk rustiger; vanaf 14 dagen eerst zonder tempo of interval. Dit zijn **vuistregels van de app**, geïnspireerd op onderzoek naar conditieverlies bij stoppen ([Mujika & Padilla, 2000](https://consensus.app/papers/details/w:029420c1-cd69-4de9-85d7-6f024483127d/)).
- **Aanpassen aan je logs:** de lange duurloop bouwt voort op wat je echt liep (ook extra lopen). Sla je twee of meer lange duurlopen op rij over, dan zakt het uitgangspunt 15% per keer. Alle sport telt als belasting (minuten × zwaarte, de session-RPE-methode; duursport voor 60%, rustig wandelen en yoga niet). Is een week meer dan 30% zwaarder dan gepland (en scheelt dat meer dan een uur gemiddeld zware sport), dan volgen kortere lopen; boven 50% ook geen tempo of interval. Vanaf 45 minuten duursport in een week mag één rustige loop vervallen, en tempo en lange duurloop staan liever niet op of direct na zwaar kracht- of sprintwerk. Sport met een datum in de toekomst telt pas als die dag er is. De studies staan in de app onder "Hoe past je schema zich aan?"; de grenswaarden zijn **vuistregels van de app**.
- **Verwachte eindtijd en pauzes:** een pauze van 14 dagen of meer vóór de wedstrijd telt als 2% langzamer, vanaf 28 dagen 4% (de helft als je actief bleef). Na afloop telt dit nog zo lang door als de pauze duurde, tot je een nieuwe referentietijd invoert. Ook dit is een **vuistregel van de app**.
- **Leren van je eigen lopen (per profiel):** lopen met tempo en hartslag bepalen je zone 2-tempo (snelheid gaat ongeveer gelijk op met je hartslagreserve; na twee lopen telt je eigen tempo helemaal). Alle vijf zones krijgen een tempo; zones waar je lopen niet in de buurt kwamen staan als schatting. Loop je sneller dan je referentietijd voorspelt, dan worden tempo's en eindtijd scherper. Lopen van vóór de app voeg je met de hand toe of uit `activities.csv` of GPX van Strava; de bestanden blijven op het apparaat. Bij een loop vul je de tijd in (uur, minuten, seconden) of het gemiddelde tempo. Toegevoegde lopen staan bij Profiel (bij de referentietijden) en in het logboek, en zijn daar te bewerken en te verwijderen. De zones blijven een benadering: de samenhang tussen hartslag en zuurstofopname verschilt per persoon.
- **Oude gegevens:** gegevens uit de eerste versie worden ongewijzigd gelezen. Vóór deze versie iets opslaat, bewaart ze een kopie onder `route42-multi-state-voor-v2`. `tests/migrate-test.js` controleert dit.
- **Oude referentietijden:** tijden van het laatste half jaar gaan voor. Is er alleen een oudere, dan rekent de app met de nieuwste daarvan en waarschuwt bij Vandaag en Profiel.
- **Nieuw plan:** wijzig je de startdatum, dan verhuizen je logs mee op datum. Wat van vóór de start is, blijft in het logboek en telt mee om van te leren.
- **Streeftijd:** de haalbaarheidsgrenzen en de blessurekans zijn **vuistregels van de app zelf**, niet wetenschappelijk gevalideerd. Onderzoek naar trainingsbelasting en blessures is niet eenduidig.

## Testen

```sh
npm install
npx playwright install chromium
npm test
```

Elke regel begint met `PASS` of `FAIL` (de browsertest ook met `AXE`). Schermafbeeldingen komen in `tests/screenshots/`.
