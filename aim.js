(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const field = byId('arena');
  const target = byId('aimTarget');
  const range = byId('range');
  const limit = 30;
  let running = false;
  let hits = 0, misses = 0, startTime = 0;
  let position = {x: 0.5, y: 0.5};

  const ticks = Array.from({length: limit}, () =>
    byId('aimTicks').appendChild(document.createElement('span')));

  const historyKey = 'fraglab.aim.v1';
  const displayDate = new Intl.DateTimeFormat('ru-RU', {
    day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit'
  });
  const seconds = ms => (ms / 1000).toFixed(2).replace('.', ',') + ' с';

  function readRounds() {
    try {
      const rows = JSON.parse(localStorage.getItem(historyKey) || '[]');
      return rows.filter(r => r && Number.isFinite(r.time) && r.time > 0 &&
        Number.isSafeInteger(r.misses) && r.misses >= 0 &&
        Number.isFinite(r.date) && Number.isFinite(new Date(r.date).getTime())).slice(0, 10);
    } catch { return []; }
  }
  let rounds = readRounds();

  function renderRounds() {
    const list = byId('aimHistory');
    list.replaceChildren();
    byId('aimEmpty').hidden = rounds.length !== 0;
    byId('aimColumns').hidden = !rounds.length;
    const best = Math.min(...rounds.map(r => r.time));
    byId('aimBest').textContent = rounds.length ? Math.round(best / limit) + ' мс' : '—';
    for (const round of rounds) {
      const li = document.createElement('li');
      if (round.time === best) li.className = 'personal-best';
      const cells = [displayDate.format(round.date), seconds(round.time),
        Math.round(round.time / limit) + ' мс', Math.round(100 * limit / (limit + round.misses)) + '%',
        round.misses];
      for (const value of cells) {
        const cell = document.createElement('span');
        cell.textContent = value;
        li.appendChild(cell);
      }
      list.appendChild(li);
    }
  }

  function record(time, misses) {
    // One entry per completed round, newest first. Never write during play.
    rounds = [{date: Date.now(), time, misses}, ...rounds].slice(0, 10);
    try {
      localStorage.setItem(historyKey, JSON.stringify(rounds));
    } catch {
      byId('aimState').textContent = 'Итог доступен до закрытия страницы';
    }
    renderRounds();
  }
  renderRounds();


  function place() {
    // Relative coordinates keep the whole target inside the field on resize.
    const inset = target.offsetWidth / 2 + 9;
    const axis = (size, fraction) => inset + Math.max(0, size - 2 * inset) * fraction;
    target.style.left = axis(field.clientWidth, position.x) + 'px';
    target.style.top = axis(field.clientHeight, position.y) + 'px';
  }

  function nextTarget() {
    let candidate;
    do {
      candidate = {x: Math.random(), y: Math.random()};
    } while (Math.hypot(candidate.x - position.x, candidate.y - position.y) < 0.24);
    position = candidate;
    place();
  }

  function update(elapsed) {
    const shots = hits + misses;
    const accuracy = shots ? Math.round(100 * hits / shots) : null;
    const average = hits ? Math.round(elapsed / hits) : null;
    byId('aimHits').textContent = String(hits).padStart(2, '0');
    byId('aimRate').textContent = accuracy ?? '—';
    byId('aimAvg').textContent = average ?? '—';
    byId('aimMiss').textContent = 'Промахи · ' + misses;
    return {accuracy, average};
  }

  function setRunning(active) {
    running = active;
    target.hidden = byId('aimStop').hidden = !active;
    byId('aimIntro').hidden = active;
    byId('aimResult').hidden = true;
    field.classList.toggle('playing', active);
  }

  function reset() {
    hits = misses = 0;
    for (const tick of ticks) tick.classList.remove('hit');
    update(0);
  }

  function start(event) {
    event.stopPropagation();
    reset();
    setRunning(true);
    byId('aimState').textContent = 'Идёт раунд';
    position = {x: 0.5, y: 0.5};
    nextTarget();
    startTime = performance.now();
  }

  function cancel() {
    if (!running) return;
    setRunning(false);
    reset();
    byId('aimState').textContent = 'Раунд прерван';
  }

  field.addEventListener('click', event => {
    if (!running) return;
    const elapsed = performance.now() - startTime;
    if (event.target !== target) {
      misses++;
      update(elapsed);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        field.animate([{boxShadow:'inset 0 0 0 2px #ff7849'}, {boxShadow:'none'}], 165);
      }
      return;
    }
    ticks[hits++].classList.add('hit');
    const {accuracy, average} = update(elapsed);
    if (hits < limit) {
      nextTarget();
      return;
    }
    setRunning(false);
    byId('aimIntro').hidden = true;
    byId('aimResult').hidden = false;
    byId('aimScore').textContent = average;
    byId('aimDetails').textContent = 'На одну цель  /  ' +
      seconds(elapsed) + ' за раунд  /  ' + accuracy + '% точности';
    byId('aimState').textContent = 'Все цели поражены';
    record(elapsed, misses);
  });

  byId('aimStart').addEventListener('click', start);
  byId('aimAgain').addEventListener('click', start);
  byId('aimStop').addEventListener('click', cancel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); });
  new ResizeObserver(() => { if (running) place(); }).observe(field);

  const expand = byId('expandRange');
  expand.hidden = !document.fullscreenEnabled;
  expand.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await range.requestFullscreen();
    } catch { expand.hidden = true; }
  });
  document.addEventListener('fullscreenchange', () => {
    expand.title = document.fullscreenElement ? 'Выйти из полноэкранного режима' : 'На весь экран';
    expand.setAttribute('aria-label', expand.title);
  });
})();
