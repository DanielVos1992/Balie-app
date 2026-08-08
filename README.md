# Balie

Kleine web-app voor het registreren van bezoekersaantallen aan de balie.

## Gebruik

```bash
npm install
npm start
```

Open daarna `http://localhost:3000`.

Klik op een van de vier knoppen (Huurder, Niet-huurder, Zakelijk, Anders), vul het
aantal bezoekers in (standaard 1) en klik op **OK**. De registratie wordt
toegevoegd aan `data/visits.csv`.

## Databricks

`data/visits.csv` is een platte CSV met header, direct bruikbaar als bron voor
Databricks (bv. via Auto Loader, `COPY INTO`, of upload naar een Volume/DBFS-pad):

```
Date,Type,Number_of_visitors
09-08-2026,huurder,3
```

- `Date` — `DD-MM-YYYY`
- `Type` — `huurder`, `niet-huurder`, `zakelijk` of `anders`
- `Number_of_visitors` — geheel getal
