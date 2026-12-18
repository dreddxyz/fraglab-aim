const planButton = document.querySelector('#showPlan');
const blocks = [5, 10, 10, 5];
const minutes = blocks.reduce((sum, value) => sum + value, 0);
planButton.addEventListener('click', () => {
  alert('Привет! В плане ' + blocks.length + ' этапа, всего ' + minutes + ' минут.');
});
const tipButton = document.querySelector('#nextTip');
const tip = document.querySelector('#sessionTip');
const tips = ['Выбери один навык для сегодняшней сессии.',
  'После сессии сохрани одно наблюдение в журнале.',
  'Сравни сегодняшнюю запись с предыдущим матчем.'];
let tipIndex = 0;
tipButton.addEventListener('click', () => {
  tipIndex = (tipIndex + 1) % tips.length;
  tip.textContent = tips[tipIndex];
});
const booking = document.querySelector('#booking');
const feedback = document.querySelector('#bookingResult');
async function loadSessions() {
  const response = await fetch('/api/sessions');
  if (!response.ok) throw new Error('Список занятий недоступен');
  for (const slot of await response.json()) {
    booking.elements.session.add(new Option(slot, slot));
  }
  booking.querySelector('button').disabled = false;
}
booking.addEventListener('submit', async event => {
  event.preventDefault();
  const button = booking.querySelector('button');
  button.disabled = true;
  try {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(booking)))
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    console.log(response.status, data);
    feedback.textContent = 'Запись № ' + data.id + ' подтверждена. ' + data.session;
  } catch (error) { feedback.textContent = error.message; }
  finally { button.disabled = false; }
});
if (location.protocol === 'file:') {
  feedback.textContent = 'Для записи в клуб откройте FragLabServer.exe.';
} else {
  loadSessions().catch(() => { feedback.textContent = 'Не удалось получить расписание. Проверьте запуск FragLabServer.exe.'; });
}
