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

Elke registratie wordt altijd eerst lokaal weggeschreven naar `data/visits.csv`
(dit is de betrouwbare bron, ook als het toestel offline is). Als de
`DATABRICKS_*`-variabelen zijn ingesteld, pusht de server daarnaast per
registratie een klein CSV-bestandje naar een Unity Catalog Volume — het
"landing zone"-patroon dat Databricks Auto Loader verwacht. Lukt de push niet
(geen netwerk, Databricks tijdelijk onbereikbaar), dan komt het bestandje in
`data/pending/` en probeert de server het elke 45 seconden opnieuw, zonder dat
de balie-gebruiker daar iets van merkt.

Elk bestandje in de Volume ziet er zo uit:

```
Date,Type,Number_of_visitors
09-08-2026,huurder,3
```

- `Date` — `DD-MM-YYYY`
- `Type` — `huurder`, `niet-huurder`, `zakelijk` of `anders`
- `Number_of_visitors` — geheel getal

### Eenmalige setup aan de Databricks-kant

1. **Volume aanmaken** (als die nog niet bestaat), bv.:
   ```sql
   CREATE VOLUME IF NOT EXISTS main.balie.visits;
   ```
   Gebruik daarbinnen een submap voor binnenkomende bestanden, bv.
   `/Volumes/main/balie/visits/incoming`.

2. **Service principal aanmaken** in de Databricks account console (Settings →
   Identity and access → Service principals). Dit is een machine-identiteit,
   niet gekoppeld aan een persoonlijk account — belangrijk omdat de app
   onbeheerd op een tablet draait.

3. **Rechten geven** aan die service principal, alleen op het benodigde pad:
   ```sql
   GRANT USE CATALOG ON CATALOG main TO `<service-principal-application-id>`;
   GRANT USE SCHEMA ON SCHEMA main.balie TO `<service-principal-application-id>`;
   GRANT WRITE VOLUME ON VOLUME main.balie.visits TO `<service-principal-application-id>`;
   ```

4. **OAuth-secret genereren** voor de service principal — dit levert een
   `client_id` en `client_secret` op.

5. **`.env` vullen** op het toestel (kopie van `.env.example`, nooit in git):
   ```
   DATABRICKS_HOST=https://<jouw-workspace>.azuredatabricks.net
   DATABRICKS_CLIENT_ID=<client id>
   DATABRICKS_CLIENT_SECRET=<client secret>
   DATABRICKS_VOLUME_PATH=/Volumes/main/balie/visits/incoming
   ```
   Zonder deze variabelen draait de app gewoon lokaal-only.

6. **Auto Loader** (of een geplande job met `COPY INTO`) laten inlezen vanaf
   die map, bv.:
   ```python
   (spark.readStream
     .format("cloudFiles")
     .option("cloudFiles.format", "csv")
     .option("header", "true")
     .schema("Date STRING, Type STRING, Number_of_visitors INT")
     .load("/Volumes/main/balie/visits/incoming")
     .writeStream
     .option("checkpointLocation", "/Volumes/main/balie/visits/_checkpoint")
     .toTable("main.balie.visits"))
   ```
