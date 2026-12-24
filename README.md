# Route42

Adaptief hardloopschema als web-app in één bestand: `index.html`. Gegevens blijven in de browser (localStorage).

Voor het icoon verwacht de pagina `R42_DEF.jpg` naast `index.html`. Dat bestand staat niet in deze repository.

## Testen

```sh
npm install
npx playwright install chromium
npm test
```

Elke regel begint met `PASS` of `FAIL`. Schermafbeeldingen komen in `tests/screenshots/`.
