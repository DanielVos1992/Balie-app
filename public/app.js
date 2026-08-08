const LABELS = {
  huurder: 'Huurder',
  'niet-huurder': 'Niet-huurder',
  zakelijk: 'Zakelijk',
  anders: 'Anders',
};

const overlay = document.getElementById('modal-overlay');
const modalSubtitle = document.getElementById('modal-subtitle');
const countInput = document.getElementById('visitor-count');
const modalError = document.getElementById('modal-error');
const okBtn = document.getElementById('modal-ok');
const cancelBtn = document.getElementById('modal-cancel');
const minusBtn = document.getElementById('stepper-minus');
const plusBtn = document.getElementById('stepper-plus');
const toast = document.getElementById('toast');
const recentSection = document.getElementById('recent-section');
const recentList = document.getElementById('recent-list');

let activeType = null;
let toastTimer = null;

function openModal(type) {
  activeType = type;
  modalSubtitle.textContent = `Type: ${LABELS[type]}`;
  countInput.value = 1;
  modalError.hidden = true;
  overlay.hidden = false;
  okBtn.disabled = false;
  requestAnimationFrame(() => countInput.focus());
}

function closeModal() {
  overlay.hidden = true;
  activeType = null;
}

function clampCount() {
  let value = parseInt(countInput.value, 10);
  if (Number.isNaN(value)) value = 1;
  value = Math.min(999, Math.max(1, value));
  countInput.value = value;
  return value;
}

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle('toast--error', isError);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3000);
}

async function submitVisit() {
  const count = clampCount();
  okBtn.disabled = true;
  modalError.hidden = true;

  try {
    const response = await fetch('/api/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: activeType, count }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Er ging iets mis.');
    }

    closeModal();
    showToast(`${LABELS[data.type] || data.type}: ${data.count} bezoeker(s) geregistreerd op ${data.date}`);
    loadRecent();
  } catch (err) {
    modalError.textContent = err.message;
    modalError.hidden = false;
  } finally {
    okBtn.disabled = false;
  }
}

async function loadRecent() {
  try {
    const response = await fetch('/api/visits/recent');
    if (!response.ok) return;
    const rows = await response.json();
    if (!rows.length) {
      recentSection.hidden = true;
      return;
    }
    recentList.innerHTML = rows
      .map(
        (row) => `<li>
          <span class="recent-type">${LABELS[row.type] || row.type}</span>
          <span class="recent-meta">${row.count} bezoeker(s) &middot; ${row.date}</span>
        </li>`
      )
      .join('');
    recentSection.hidden = false;
  } catch {
    // Stille fout: het overzicht is decoratief, registratie werkt onafhankelijk hiervan.
  }
}

document.getElementById('button-grid').addEventListener('click', (event) => {
  const button = event.target.closest('.visitor-btn');
  if (!button) return;
  openModal(button.dataset.type);
});

minusBtn.addEventListener('click', () => {
  countInput.value = Math.max(1, (parseInt(countInput.value, 10) || 1) - 1);
});

plusBtn.addEventListener('click', () => {
  countInput.value = Math.min(999, (parseInt(countInput.value, 10) || 1) + 1);
});

countInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') submitVisit();
});

okBtn.addEventListener('click', submitVisit);
cancelBtn.addEventListener('click', closeModal);

overlay.addEventListener('click', (event) => {
  if (event.target === overlay) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !overlay.hidden) closeModal();
});

loadRecent();
