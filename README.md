# STR Oefenzaken

Maakt verzonnen STR-profielen om op te oefenen, met een antwoordblad. Je benoemt de pieken (allel, stutter of artefact), schat het aantal personen en vergelijkt het spoor met drie referentieprofielen. Daarna kijkt het programma je antwoorden na en laat het per piek zien waar het signaal vandaan komt.

Er zit geen enkel echt monster in. Alles draait op je eigen computer.

*English: makes invented STR electropherograms with an answer key, for practice. Runs offline in your browser; use the English button at the bottom left.*

<!-- screenshots:start -->
<img src="docs/screenshots/overview.png" alt="STR Oefenzaken met een verzonnen spoor: de pieken per kleurstof en de knoppen om ze te benoemen" width="1200">
<!-- screenshots:end -->

## Gebruiken

1. Download `STR-Oefenzaken.html` bij [Releases](../../releases/latest).
2. Dubbelklik op het bestand. Het werkt zonder installatie en ook zonder internet.

## Wat het kan

- Drie niveaus: van één persoon met genoeg DNA tot een mengsel van drie personen met drop-out
- Zelf instellen: aantal personen, verhouding, hoeveelheid DNA, degradatie en artefacten
- Een zaakcode van 7 tekens: dezelfde code geeft op elke computer dezelfde zaak. Een link met `#EB0-0191` erachter opent die zaak direct
- Een studentpakket zonder antwoorden (afbeelding, referentieprofielen en `.fsa`-bestanden van spoor en ladder)
- Een antwoordblad als CSV voor Excel, met de opbouw van elke piek

## Updates

Het programma vraagt hoogstens één keer per dag bij GitHub of er een nieuwe versie is. Er gaat niets over je zaken of antwoorden mee, en alle andere verbindingen blokkeert de browser. Met *Bijwerken* vervangen Chrome en Edge het eigen bestand; andere browsers slaan de nieuwe versie op als download. Uitzetten kan bij *Uitleg en bronnen*.

## Waar je op moet letten

- Alleen om te oefenen. Niet geschikt om software of methoden te valideren.
- Wie de zaakcode in dit programma invult, kan het antwoord zien. Het studentpakket noemt die code.
- De allelfrequenties komen uit de VS (groep Caucasian), niet uit Nederland.
- Personen zijn nooit familie van elkaar. Trisomie, mutaties en overbelasting ontbreken.
- De `.fsa`-bestanden zijn gecontroleerd met een eigen lezer en met Biopython, niet met GeneMapper of OSIRIS.

## Waar de getallen vandaan komen

| Onderdeel | Bron |
|---|---|
| Stutter per marker en de grens van 175 RFU | [Ludeman et al. 2018](https://doi.org/10.1007/s00414-018-1817-5), tabel 4 (GlobalFiler) |
| Fragmentlengten | Gemeten in een echte GlobalFiler-ladder (`GF_ladder.hid`) uit de [NIST Forensic DNA Open Dataset](https://doi.org/10.18434/M32157) |
| Allelfrequenties | NIST 1036, Caucasian, 361 personen: [Hill 2013, corrigendum Steffen 2017](https://doi.org/10.1016/j.fsigen.2017.08.011) |
| Allelfrequenties DYS391 | FBI, Caucasian, 194 mannen, via [forensicpopdata](https://cran.r-project.org/package=forensicpopdata) |
| Kleine pieken variëren meer | [Duke et al. 2023](https://doi.org/10.3390/genes14010102) |
| Degradatie, exponentieel met de lengte | [Karkar et al. 2019](https://doi.org/10.1186/s12859-019-3074-0) |

Zelf gekozen, dus niet gemeten: 4000 RFU per allel bij 1 ng, de mate van spreiding, de sterkte van de degradatie en de kans op pull-up, spikes en drop-in.

## Voor ontwikkelaars

Er zijn geen dependencies. `data.js` bevat de gepubliceerde getallen, `generate.js` het model en de bestanden, `app.js` de interface, `text.js` de teksten en `updater.js` de updates (uit [tool-starter](https://github.com/svgbml/tool-starter)).

```
node --test       # tests
node build.js     # maakt dist/STR-Oefenzaken.html
```

Een versie uitbrengen: verhoog `version` in `tool.js` en start bij *Actions* de workflow *Release*. De updater leest de branch `program`, die deze workflow bijwerkt. De controle van de download herkent een kapot bestand, maar beschermt niet als iemand toegang heeft tot het GitHub-account.

Een wijziging in het model verandert ook bestaande zaakcodes. Een test bewaakt dat.
