require('dotenv').config();

const express = require('express');
const fs = require('fs');
const path = require('path');
const databricks = require('./src/databricks');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const CSV_PATH = path.join(DATA_DIR, 'visits.csv');
const CSV_HEADER = 'Date,Type,Number_of_visitors\n';

const VALID_TYPES = ['huurder', 'niet-huurder', 'zakelijk', 'anders'];

function ensureCsv() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(CSV_PATH)) fs.writeFileSync(CSV_PATH, CSV_HEADER, 'utf8');
}

function formatDateDDMMYYYY(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/visits', (req, res) => {
  const { type, count } = req.body || {};

  if (typeof type !== 'string' || !VALID_TYPES.includes(type.toLowerCase())) {
    return res.status(400).json({ error: 'Ongeldig type bezoeker.' });
  }

  const numberOfVisitors = Number(count);
  if (!Number.isInteger(numberOfVisitors) || numberOfVisitors < 1 || numberOfVisitors > 999) {
    return res.status(400).json({ error: 'Aantal moet een geheel getal tussen 1 en 999 zijn.' });
  }

  ensureCsv();

  const row = {
    date: formatDateDDMMYYYY(new Date()),
    type: type.toLowerCase(),
    count: numberOfVisitors,
  };

  const line = `${row.date},${row.type},${row.count}\n`;
  fs.appendFileSync(CSV_PATH, line, 'utf8');

  res.status(201).json(row);

  databricks.pushRow(row).catch((err) => console.warn(`Onverwachte fout bij Databricks-push: ${err.message}`));
});

app.get('/api/visits/recent', (req, res) => {
  ensureCsv();
  const content = fs.readFileSync(CSV_PATH, 'utf8').trim().split('\n');
  const rows = content.slice(1).slice(-8).reverse().map((line) => {
    const [date, type, count] = line.split(',');
    return { date, type, count: Number(count) };
  });
  res.json(rows);
});

ensureCsv();
databricks.startRetryLoop();
databricks.flushPending().catch((err) => console.warn(`Fout bij initiële wachtrij-verwerking: ${err.message}`));

app.listen(PORT, () => {
  console.log(`Balie-app draait op http://localhost:${PORT}`);
  console.log(`Data wordt weggeschreven naar ${CSV_PATH}`);
  console.log(
    databricks.ENABLED
      ? 'Databricks-integratie is actief: registraties worden ook naar de Volume gepusht.'
      : 'Databricks-integratie staat uit (lokaal-only modus).'
  );
});
