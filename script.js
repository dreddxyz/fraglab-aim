const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const routineChecks = $$('#routineList input[type="checkbox"]');
const utilityChecks = $$('.utility-item input[type="checkbox"]');
const HISTORY_KEY = 'fraglab-match-history-v1';
const SESSIONS_KEY = 'fraglab-completed-sessions-v1';

function updateRoutine() {
  const total = routineChecks.length;
  const done = routineChecks.filter(x => x.checked).length;
  const percent = Math.round(done / total * 100);
  $('#routineCount').textContent = `${done} / ${total}`;
  $('#routinePercent').innerHTML = `${percent}<small>%</small>`;
  $('#routineBar').style.width = `${percent}%`;
  $('#circleValue').style.strokeDashoffset = String(314 - 314 * percent / 100);
  const messages = [
    'Отметь первую задачу, чтобы начать сессию.',
    'Хороший старт. Держи фокус на качестве движений.',
    'Разогрев сделан. Теперь работай над стабильностью.',
    'Почти готово. Остался разбор — не пропускай его.',
    'Сессия закрыта. Красиво! Запомни, что получилось лучше всего.'
  ];
  $('#routineMessage').textContent = messages[done];
  if (done === total && !window._sessionCounted) {
    let sessions = Number(localStorage.getItem(SESSIONS_KEY) || 0) + 1;
    localStorage.setItem(SESSIONS_KEY, String(sessions));
    $('#sessionsDone').textContent = sessions;
    window._sessionCounted = true;
  }
  if (done < total) window._sessionCounted = false;
}
function updateUtility() {
  const done = utilityChecks.filter(x => x.checked).length;
  $('#utilityCount').textContent = `${done} / ${utilityChecks.length} изучено`;
  $('#utilityDone').innerHTML = `${done}<small> / 4</small>`;
}
routineChecks.forEach(input => input.addEventListener('change', updateRoutine));
utilityChecks.forEach(input => input.addEventListener('change', updateUtility));
$('#resetRoutine').addEventListener('click', () => {
  routineChecks.forEach(x => x.checked = false);
  updateRoutine();
});
function getHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}
function renderHistory() {
  const history = getHistory();
  const root = $('#matchHistory');
  if (!history.length) {
    root.innerHTML = '<p class="empty-history">Пока пусто. Добавь первый матч — анализ начинается с записи.</p>';
    return;
  }
  root.innerHTML = history.map(item => {
    const resultClass = item.result === 'win' ? 'result-win' : item.result === 'loss' ? 'result-loss' : 'result-draw';
    const resultText = item.result === 'win' ? 'ПОБЕДА' : item.result === 'loss' ? 'ПОРАЖЕНИЕ' : 'НИЧЬЯ';
    return `<article class="history-item"><b>${escapeHTML(item.map)}</b><span class="result-pill ${resultClass}">${resultText}</span><span>K ${item.kills}</span><span>D ${item.deaths}</span><span class="history-note">${escapeHTML(item.note || 'Без заметки')}</span></article>`;
  }).join('');
}
function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
$('#matchForm').addEventListener('submit', event => {
  event.preventDefault();
  const item = {
    map: $('#mapName').value,
    result: $('#matchResult').value,
    kills: Math.max(0, Number($('#kills').value) || 0),
    deaths: Math.max(0, Number($('#deaths').value) || 0),
    note: $('#reviewNote').value.trim(),
    date: new Date().toLocaleDateString('ru-RU')
  };
  const history = [item, ...getHistory()].slice(0, 12);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistory();
  $('#logFeedback').textContent = 'МАТЧ СОХРАНЁН ✓';
  $('#reviewNote').value = '';
  setTimeout(() => $('#logFeedback').textContent = '', 2600);
});
$('#clearHistory').addEventListener('click', () => {
  if (!getHistory().length) return;
  if (confirm('Удалить всю историю матчей?')) {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  }
});
$('#sessionsDone').textContent = localStorage.getItem(SESSIONS_KEY) || '0';
updateRoutine(); updateUtility(); renderHistory();
