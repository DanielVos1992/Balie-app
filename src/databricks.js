const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const PENDING_DIR = path.join(DATA_DIR, 'pending');

const HOST = (process.env.DATABRICKS_HOST || '').replace(/\/+$/, '');
const CLIENT_ID = process.env.DATABRICKS_CLIENT_ID || '';
const CLIENT_SECRET = process.env.DATABRICKS_CLIENT_SECRET || '';
const VOLUME_PATH = (process.env.DATABRICKS_VOLUME_PATH || '').replace(/\/+$/, '');

const ENABLED = Boolean(HOST && CLIENT_ID && CLIENT_SECRET && VOLUME_PATH);
const RETRY_INTERVAL_MS = 45_000;
const CSV_HEADER = 'Date,Type,Number_of_visitors\n';

let cachedToken = null;
let cachedTokenExpiry = 0;

if (!ENABLED) {
  console.warn(
    'Databricks-integratie staat uit: zet DATABRICKS_HOST, DATABRICKS_CLIENT_ID, ' +
      'DATABRICKS_CLIENT_SECRET en DATABRICKS_VOLUME_PATH om registraties naar een Volume te pushen.'
  );
}

function ensurePendingDir() {
  if (!fs.existsSync(PENDING_DIR)) fs.mkdirSync(PENDING_DIR, { recursive: true });
}

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiry) return cachedToken;

  const response = await fetch(`${HOST}/oidc/v1/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`,
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'all-apis' }),
  });

  if (!response.ok) {
    throw new Error(`Kon geen Databricks-token ophalen (${response.status}): ${await response.text()}`);
  }

  const data = await response.json();
  cachedToken = data.access_token;
  cachedTokenExpiry = now + (data.expires_in - 60) * 1000;
  return cachedToken;
}

function rowFileName(row) {
  const unique = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  return `${row.date.split('-').reverse().join('')}-${row.type}-${unique}.csv`;
}

function rowToCsv(row) {
  return `${CSV_HEADER}${row.date},${row.type},${row.count}\n`;
}

async function uploadToVolume(fileName, content) {
  const token = await getAccessToken();
  const response = await fetch(
    `${HOST}/api/2.0/fs/files${VOLUME_PATH}/${fileName}?overwrite=false`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
      },
      body: content,
    }
  );

  if (!response.ok) {
    throw new Error(`Upload naar Volume mislukt (${response.status}): ${await response.text()}`);
  }
}

function queueForRetry(fileName, content) {
  ensurePendingDir();
  fs.writeFileSync(path.join(PENDING_DIR, fileName), content, 'utf8');
}

async function pushRow(row) {
  if (!ENABLED) return;

  const fileName = rowFileName(row);
  const content = rowToCsv(row);

  try {
    await uploadToVolume(fileName, content);
  } catch (err) {
    console.warn(`Push naar Databricks Volume mislukt, zet in wachtrij: ${err.message}`);
    queueForRetry(fileName, content);
  }
}

async function flushPending() {
  if (!ENABLED) return;
  ensurePendingDir();

  const files = fs.readdirSync(PENDING_DIR);
  for (const fileName of files) {
    const filePath = path.join(PENDING_DIR, fileName);
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      await uploadToVolume(fileName, content);
      fs.unlinkSync(filePath);
      console.log(`Wachtrij-registratie alsnog gepusht naar Volume: ${fileName}`);
    } catch (err) {
      console.warn(`Wachtrij-registratie nog steeds niet te pushen (${fileName}): ${err.message}`);
    }
  }
}

function startRetryLoop() {
  if (!ENABLED) return;
  setInterval(() => {
    flushPending().catch((err) => console.warn(`Fout tijdens wachtrij-verwerking: ${err.message}`));
  }, RETRY_INTERVAL_MS);
}

module.exports = { ENABLED, pushRow, flushPending, startRetryLoop };
