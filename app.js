const STORAGE_KEY = 'lifeos-v1';

const TABS = [
  { id: 'home', label: 'Accueil', icon: '🏠' },
  { id: 'swim', label: 'Natation', icon: '🏊' },
  { id: 'study', label: 'Études', icon: '🎓' },
  { id: 'books', label: 'Lecture', icon: '📚' },
  { id: 'week', label: 'Semaine', icon: '📅' }
];

let currentTab = 'home';
let restInterval = null;
let restRemaining = 0;
let data;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayISO() {
  return toISODate(new Date());
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function addDaysISO(date, days) {
  return toISODate(addDays(date, days));
}

function startOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

function formatDate(iso) {
  if (!iso) return '';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('fr', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
}

function formatTimer(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function pacePer100(minutes, distance) {
  if (!distance || !minutes) return '';
  const pace = minutes / (distance / 100);
  const whole = Math.floor(pace);
  let seconds = Math.round((pace - whole) * 60);

  if (seconds === 60) {
    return `${whole + 1}:00 /100m`;
  }

  return `${whole}:${String(seconds).padStart(2, '0')} /100m`;
}

function bookProgress(book) {
  if (!book.total) return 0;
  return Math.min(100, Math.round((book.current / book.total) * 100));
}

function subjectName(id) {
  const subject = data.subjects.find(s => s.id === id);
  return subject ? subject.name : 'Général';
}

function selected(value, current) {
  return value === current ? 'selected' : '';
}

function defaultData() {
  const today = todayISO();
  const in3 = addDaysISO(new Date(), 3);

  return {
    tasks: [
      {
        id: uid(),
        title: 'Réviser bilan comptable',
        due: today,
        done: false,
        category: 'Études'
      },
      {
        id: uid(),
        title: 'Lire 15 pages',
        due: today,
        done: false,
        category: 'Lecture'
      }
    ],
    swimSessions: [],
    subjects: [
      {
        id: 'sub-compta',
        name: 'Comptabilité financière',
        color: '#3b82f6',
        progress: 15
      },
      {
        id: 'sub-tva',
        name: 'Fiscalité / TVA',
        color: '#34d399',
        progress: 5
      },
      {
        id: 'sub-droit',
        name: 'Droit',
        color: '#fbbf24',
        progress: 5
      },
      {
        id: 'sub-eco',
        name: 'Économie',
        color: '#f472b6',
        progress: 0
      },
      {
        id: 'sub-excel',
        name: 'Excel',
        color: '#a78bfa',
        progress: 10
      }
    ],
    deadlines: [
      {
        id: uid(),
        subjectId: 'sub-compta',
        title: 'Interrogation bilan',
        type: 'examen',
        due: in3,
        done: false
      }
    ],
    studySessions: [],
    books: [
      {
        id: uid(),
        title: 'Atomic Habits',
        author: 'James Clear',
        status: 'reading',
        current: 25,
        total: 320,
        tags: ['habitudes', 'productivité']
      }
    ],
    catalog: [
      {
        title: 'Deep Work',
        author: 'Cal Newport',
        pages: 300,
        tags: ['focus', 'études'],
        reason: 'Pour améliorer ta concentration pendant les études.'
      },
      {
        title: 'Atomic Habits',
        author: 'James Clear',
        pages: 320,
        tags: ['habitudes', 'discipline'],
        reason: 'Pour construire une routine régulière.'
      },
      {
        title: 'Make It Stick',
        author: 'Peter C. Brown',
        pages: 280,
        tags: ['mémoire', 'études'],
        reason: 'Pour mieux réviser et mémoriser.'
      },
      {
        title: 'Manuel de comptabilité générale',
        author: 'À compléter',
        pages: 250,
        tags: ['comptabilité', 'HELMo'],
        reason: 'Pour renforcer tes bases de comptabilité.'
      },
      {
        title: 'Excel pour la gestion',
        author: 'À compléter',
        pages: 200,
        tags: ['excel', 'bureautique'],
        reason: 'Utile pour la comptabilité et les travaux pratiques.'
      }
    ]
  };
}

function loadData() {
  const base = defaultData();

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;

    const parsed = JSON.parse(raw);
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

data = loadData();

function getWeekStats() {
  const start = startOfWeek(new Date());
  const labels = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const swim = [];
  const study = [];
  const tasks = [];

  for (let i = 0; i < 7; i++) {
    const date = toISODate(addDays(start, i));

    swim.push(
      data.swimSessions
        .filter(s => s.date === date)
        .reduce((sum, s) => sum + Number(s.minutes || 0), 0)
    );

    study.push(
      data.studySessions
        .filter(s => s.date === date)
        .reduce((sum, s) => sum + Number(s.minutes || 0), 0)
    );

    tasks.push(
      data.tasks.filter(t => t.due === date && t.done).length
    );
  }

  return { labels, swim, study, tasks };
}

function getRecommendations() {
  const recs = [];
  const today = todayISO();

  const upcoming = data.deadlines
    .filter(d => !d.done && d.due >= today)
    .sort((a, b) => a.due.localeCompare(b.due))[0];

  if (upcoming) {
    recs.push(
      `Bloque 25 minutes pour préparer « ${escapeHTML(upcoming.title)} » (${escapeHTML(subjectName(upcoming.subjectId))}).`
    );
  }

  const start = startOfWeek(new Date());
  const weekDays = [...Array(7)].map((_, i) => toISODate(addDays(start, i)));
  const swimCount = data.swimSessions.filter(s => weekDays.includes(s.date)).length;

  if (swimCount === 0) {
    recs.push('Aucune séance de natation cette semaine. Ajoute une séance de 30 longueurs.');
  }

  const currentBook = data.books.find(b => b.status === 'reading');

  if (currentBook) {
    recs.push(`Lis 10 pages de « ${escapeHTML(currentBook.title)} ».`);
  }

  const tasksToday = data.tasks.filter(t => t.due === today && !t.done).length;

  if (tasksToday === 0) {
    recs.push('Ajoute une petite tâche pour aujourd’hui.');
  }

  return recs.slice(0, 4);
}

function taskItem(task) {
  return `
    <div class="item ${task.done ? 'done' : ''}">
      <input type="checkbox" class="task-check" data-id="${task.id}" ${task.done ? 'checked' : ''}>
      <div class="item-body">
        <strong>${escapeHTML(task.title)}</strong>
        <small>${formatDate(task.due)} · ${escapeHTML(task.category || 'Général')}</small>
      </div>
      <button class="icon-btn danger task-delete" data-id="${task.id}">✕</button>
    </div>
  `;
}

function deadlineItem(deadline) {
  return `
    <div class="item ${deadline.done ? 'done' : ''}">
      <input type="checkbox" class="deadline-check" data-id="${deadline.id}" ${deadline.done ? 'checked' : ''}>
      <div class="item-body">
        <strong>${escapeHTML(deadline.title)}</strong>
        <small>${formatDate(deadline.due)} · ${escapeHTML(subjectName(deadline.subjectId))} · ${escapeHTML(deadline.type)}</small>
      </div>
      <button class="icon-btn danger deadline-delete" data-id="${deadline.id}">✕</button>
    </div>
  `;
}

function swimItem(session) {
  return `
    <div class="item">
      <div class="item-body">
        <strong>🏊 Natation</strong>
        <small>${session.lengths} longueurs · ${session.minutes} min · ${session.distance || 0} m</small>
      </div>
    </div>
  `;
}

function studyItem(session) {
  return `
    <div class="item">
      <div class="item-body">
        <strong>🎓 ${escapeHTML(subjectName(session.subjectId))}</strong>
        <small>${session.minutes} min</small>
      </div>
    </div>
  `;
}

function barChart(container, values, labels, color) {
  if (!container) return;

  const max = Math.max(...values, 1);

  container.innerHTML = `
    <div class="chart">
      ${values.map((value, index) => {
        const height = Math.max(6, Math.round((value / max) * 120));
        return `
          <div class="chart-col">
            <div class="chart-value">${value}</div>
            <div class="chart-bar" style="height:${height}px; background:${color}"></div>
            <div class="chart-label">${labels[index]}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function attachTaskListeners(root = document) {
  $$('.task-check', root).forEach(input => {
    input.onchange = () => {
      const task = data.tasks.find(t => t.id === input.dataset.id);
      if (!task) return;

      task.done = input.checked;
      saveData();
      renderApp();
    };
  });

  $$('.task-delete', root).forEach(button => {
    button.onclick = () => {
      data.tasks = data.tasks.filter(t => t.id !== button.dataset.id);
      saveData();
      renderApp();
    };
  });
}

function attachDeadlineListeners(root = document) {
  $$('.deadline-check', root).forEach(input => {
    input.onchange = () => {
      const deadline = data.deadlines.find(d => d.id === input.dataset.id);
      if (!deadline) return;

      deadline.done = input.checked;
      saveData();
      renderApp();
    };
  });

  $$('.deadline-delete', root).forEach(button => {
    button.onclick = () => {
      data.deadlines = data.deadlines.filter(d => d.id !== button.dataset.id);
      saveData();
      renderApp();
    };
  });
}

function startRest(seconds) {
  clearInterval(restInterval);
  restRemaining = seconds;
  updateRestDisplay();

  restInterval = setInterval(() => {
    restRemaining -= 1;

    if (restRemaining <= 0) {
      restRemaining = 0;
      updateRestDisplay();
      stopRest(true);
      return;
    }

    updateRestDisplay();
  }, 1000);
}

function stopRest(finished = false) {
  clearInterval(restInterval);
  restInterval = null;

  if (!finished) {
    restRemaining = 0;
  }

  updateRestDisplay();

  if (finished && navigator.vibrate) {
    navigator.vibrate([200, 100, 200]);
  }
}

function updateRestDisplay() {
  const el = $('#rest-time');
  if (!el) return;

  el.textContent = formatTimer(restRemaining);

  if (restRemaining === 0) {
    el.classList.add('done');
  } else {
    el.classList.remove('done');
  }
}

function addTaskHandler(event) {
  event.preventDefault();

  const title = $('#task-title').value.trim();
  const due = $('#task-due').value || todayISO();
  const category = $('#task-category') ? $('#task-category').value : 'Général';

  if (!title) return;

  data.tasks.push({
    id: uid(),
    title,
    due,
    done: false,
    category
  });

  saveData();
  renderApp();
}

function addSwimHandler(event) {
  event.preventDefault();

  const date = $('#swim-date').value || todayISO();
  const poolLength = Number($('#swim-pool').value);
  const lengths = Number($('#swim-lengths').value);
  const minutes = Number($('#swim-minutes').value);
  const notes = $('#swim-notes').value.trim();

  if (!lengths || !minutes) return;

  data.swimSessions.push({
    id: uid(),
    date,
    poolLength,
    lengths,
    minutes,
    notes,
    distance: lengths * poolLength
  });

  saveData();
  renderApp();
}

function addDeadlineHandler(event) {
  event.preventDefault();

  const title = $('#deadline-title').value.trim();
  const subjectId = $('#deadline-subject').value;
  const type = $('#deadline-type').value;
  const due = $('#deadline-date').value || todayISO();

  if (!title) return;

  data.deadlines.push({
    id: uid(),
    subjectId,
    title,
    type,
    due,
    done: false
  });

  saveData();
  renderApp();
}

function addStudySessionHandler(event) {
  event.preventDefault();

  const subjectId = $('#study-subject').value;
  const minutes = Number($('#study-minutes').value);
  const date = $('#study-date').value || todayISO();

  if (!minutes) return;

  data.studySessions.push({
    id: uid(),
    subjectId,
    minutes,
    date
  });

  saveData();
  renderApp();
}

function addBookHandler(event) {
  event.preventDefault();

  const title = $('#book-title').value.trim();
  const author = $('#book-author').value.trim();
  const total = Number($('#book-pages').value) || 0;
  const tags = $('#book-tags').value
    .split(',')
    .map(tag => tag.trim())
    .filter(Boolean);

  if (!title) return;

  data.books.push({
    id: uid(),
    title,
    author,
    status: 'to-read',
    current: 0,
    total,
    tags
  });

  saveData();
  renderApp();
}

function renderNav() {
  const nav = $('#nav');

  nav.innerHTML = TABS.map(tab => `
    <button class="nav-btn ${currentTab === tab.id ? 'active' : ''}" data-tab="${tab.id}">
      <span>${tab.icon}</span>
      <span>${tab.label}</span>
    </button>
  `).join('');

  $$('.nav-btn').forEach(button => {
    button.onclick = () => {
      currentTab = button.dataset.tab;
      renderApp();
    };
  });
}

function renderApp() {
  const main = $('#main');

  renderNav();

  $('#today-label').textContent = new Date().toLocaleDateString('fr', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  if (currentTab === 'home') renderHome(main);
  if (currentTab === 'swim') renderSwim(main);
  if (currentTab === 'study') renderStudy(main);
  if (currentTab === 'books') renderBooks(main);
  if (currentTab === 'week') renderWeek(main);

  updateRestDisplay();
}

function renderHome(main) {
  const today = todayISO();
  const tasksToday = data.tasks
    .filter(t => t.due === today)
    .sort((a, b) => a.done - b.done);

  const nextDeadline = data.deadlines
    .filter(d => !d.done && d.due >= today)
    .sort((a, b) => a.due.localeCompare(b.due))[0];

  const lastSwim = [...data.swimSessions]
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  const currentBook = data.books.find(b => b.status === 'reading') || data.books[0];
  const recs = getRecommendations();
  const stats = getWeekStats();

  main.innerHTML = `
    <div class="card">
      <h2>✅ Tâches du jour</h2>

      <form id="task-form" class="form-grid">
        <input id="task-title" class="full" placeholder="Nouvelle tâche" required>
        <input id="task-due" type="date" value="${today}">
        <select id="task-category">
          <option>Général</option>
          <option>Études</option>
          <option>Natation</option>
          <option>Lecture</option>
          <option>Autre</option>
        </select>
        <button type="submit">Ajouter</button>
      </form>

      <div style="margin-top:14px">
        ${tasksToday.map(taskItem).join('') || '<p class="muted">Aucune tâche aujourd’hui.</p>'}
      </div>
    </div>

    <div class="card">
      <h2>💡 Recommandations</h2>
      ${recs.length
        ? `<ul class="list">${recs.map(rec => `<li>${rec}</li>`).join('')}</ul>`
        : '<p class="muted">Aucune recommandation pour le moment.</p>'}
    </div>

    <div class="card">
      <h2>🧭 Résumé</h2>
      <div class="grid-two">
        <article class="mini">
          <h3>🎓 Prochaine échéance</h3>
          <p>
            ${nextDeadline
              ? `${escapeHTML(nextDeadline.title)}<br><small>${formatDate(nextDeadline.due)} · ${escapeHTML(subjectName(nextDeadline.subjectId))}</small>`
              : 'Aucune échéance.'}
          </p>
        </article>

        <article class="mini">
          <h3>🏊 Dernière séance</h3>
          <p>
            ${lastSwim
              ? `${lastSwim.lengths} longueurs · ${lastSwim.minutes} min<br><small>${lastSwim.distance || 0} m · ${pacePer100(lastSwim.minutes, lastSwim.distance)}</small>`
              : 'Aucune séance.'}
          </p>
        </article>

        <article class="mini">
          <h3>📚 Lecture</h3>
          <p>
            ${currentBook
              ? `${escapeHTML(currentBook.title)}<br><small>${bookProgress(currentBook)}% · page ${currentBook.current}/${currentBook.total || '?'}</small>`
              : 'Aucun livre.'}
          </p>
        </article>

        <article class="mini">
          <h3>🎯 Objectif</h3>
          <p>Garder une semaine régulière : études, natation, lecture.</p>
        </article>
      </div>
    </div>

    <div class="card">
      <h2>📊 Semaine</h2>

      <h3 class="muted">Natation (minutes)</h3>
      <div id="home-swim-chart"></div>

      <h3 class="muted" style="margin-top:18px">Études (minutes)</h3>
      <div id="home-study-chart"></div>

      <h3 class="muted" style="margin-top:18px">Tâches terminées</h3>
      <div id="home-task-chart"></div>
    </div>
  `;

  $('#task-form').addEventListener('submit', addTaskHandler);
  attachTaskListeners(main);

  barChart($('#home-swim-chart'), stats.swim, stats.labels, 'var(--cyan)');
  barChart($('#home-study-chart'), stats.study, stats.labels, 'var(--green)');
  barChart($('#home-task-chart'), stats.tasks, stats.labels, 'var(--amber)');
}

function renderSwim(main) {
  const stats = getWeekStats();
  const sessions = [...data.swimSessions].sort((a, b) => b.date.localeCompare(a.date));

  main.innerHTML = `
    <div class="card">
      <h2>🏊 Nouvelle séance</h2>

      <form id="swim-form" class="form-grid">
        <input id="swim-date" type="date" value="${todayISO()}">
        <select id="swim-pool">
          <option value="25" selected>Piscine 25 m</option>
          <option value="50">Piscine 50 m</option>
        </select>

        <input id="swim-lengths" type="number" min="0" placeholder="Longueurs" required>
        <input id="swim-minutes" type="number" min="0" placeholder="Minutes" required>

        <textarea id="swim-notes" class="full" placeholder="Notes : technique, sensation, vitesse..."></textarea>

        <button type="submit">Enregistrer la séance</button>
      </form>
    </div>

    <div class="card">
      <h2>⏱️ Minuteur de repos</h2>
      <div id="rest-time" class="timer">00:00</div>

      <div class="form-grid">
        <button class="rest-btn secondary" data-sec="30">30 s</button>
        <button class="rest-btn secondary" data-sec="45">45 s</button>
        <button class="rest-btn secondary" data-sec="60">60 s</button>
        <button class="rest-btn secondary" data-sec="90">90 s</button>
        <button id="rest-stop" class="full">Stop</button>
      </div>
    </div>

    <div class="card">
      <h2>📈 Minutes cette semaine</h2>
      <div id="swim-chart"></div>
    </div>

    <div class="card">
      <h2>🗂️ Historique</h2>
      ${sessions.map(session => `
        <div class="item vertical">
          <div class="row">
            <strong>${formatDate(session.date)}</strong>
            <button class="icon-btn danger swim-delete" data-id="${session.id}">✕</button>
          </div>
          <p style="margin:8px 0 0">
            ${session.lengths} longueurs · ${session.minutes} min · ${session.distance || 0} m
            ${session.distance ? `· ${pacePer100(session.minutes, session.distance)}` : ''}
          </p>
          ${session.notes ? `<small>${escapeHTML(session.notes)}</small>` : ''}
        </div>
      `).join('') || '<p class="muted">Pas encore de séance.</p>'}
    </div>
  `;

  $('#swim-form').addEventListener('submit', addSwimHandler);

  $$('.rest-btn').forEach(button => {
    button.onclick = () => startRest(Number(button.dataset.sec));
  });

  $('#rest-stop').onclick = () => stopRest(false);

  $$('.swim-delete').forEach(button => {
    button.onclick = () => {
      data.swimSessions = data.swimSessions.filter(s => s.id !== button.dataset.id);
      saveData();
      renderApp();
    };
  });

  barChart($('#swim-chart'), stats.swim, stats.labels, 'var(--cyan)');
  updateRestDisplay();
}

function renderStudy(main) {
  const stats = getWeekStats();

  const deadlines = [...data.deadlines]
    .sort((a, b) => a.due.localeCompare(b.due));

  const subjectOptions = data.subjects
    .map(subject => `<option value="${subject.id}">${escapeHTML(subject.name)}</option>`)
    .join('');

  main.innerHTML = `
    <div class="card">
      <h2>🎓 Matières</h2>
      ${data.subjects.map(subject => `
        <div class="item vertical" style="border-left:4px solid ${subject.color}">
          <div class="row">
            <strong>${escapeHTML(subject.name)}</strong>
            <span>${subject.progress}%</span>
          </div>
          <input class="subject-range" type="range" min="0" max="100" value="${subject.progress}" data-id="${subject.id}">
        </div>
      `).join('')}
    </div>

    <div class="card">
      <h2>📌 Échéances</h2>

      <form id="deadline-form" class="form-grid">
        <input id="deadline-title" class="full" placeholder="Titre : examen, travail, exercices..." required>

        <select id="deadline-subject">
          ${subjectOptions}
        </select>

        <select id="deadline-type">
          <option value="examen">Examen</option>
          <option value="interrogation">Interrogation</option>
          <option value="travail">Travail à rendre</option>
          <option value="exercices">Exercices</option>
          <option value="autre">Autre</option>
        </select>

        <input id="deadline-date" type="date" value="${todayISO()}">
        <button type="submit">Ajouter</button>
      </form>

      <div style="margin-top:14px">
        ${deadlines.map(deadlineItem).join('') || '<p class="muted">Aucune échéance.</p>'}
      </div>
    </div>

    <div class="card">
      <h2>🕒 Session d’études</h2>

      <form id="study-form" class="form-grid">
        <select id="study-subject">
          ${subjectOptions}
        </select>

        <input id="study-minutes" type="number" min="1" placeholder="Minutes" required>
        <input id="study-date" type="date" value="${todayISO()}">

        <button type="submit">Enregistrer</button>
      </form>
    </div>

    <div class="card">
      <h2>📈 Minutes d’études cette semaine</h2>
      <div id="study-chart"></div>
    </div>
  `;

  $('#deadline-form').addEventListener('submit', addDeadlineHandler);
  $('#study-form').addEventListener('submit', addStudySessionHandler);

  $$('.subject-range').forEach(input => {
    input.onchange = () => {
      const subject = data.subjects.find(s => s.id === input.dataset.id);
      if (!subject) return;

      subject.progress = Number(input.value);
      saveData();
      renderApp();
    };
  });

  attachDeadlineListeners(main);
  barChart($('#study-chart'), stats.study, stats.labels, 'var(--green)');
}

function renderBooks(main) {
  const recommendations = data.catalog.filter(catalogItem => {
    return !data.books.some(book => book.title.toLowerCase() === catalogItem.title.toLowerCase());
  });

  main.innerHTML = `
    <div class="card">
      <h2>📚 Ajouter un livre</h2>

      <form id="book-form" class="form-grid">
        <input id="book-title" class="full" placeholder="Titre" required>
        <input id="book-author" placeholder="Auteur">
        <input id="book-pages" type="number" min="0" placeholder="Pages">
        <input id="book-tags" class="full" placeholder="Tags : comptabilité, productivité, sport...">
        <button type="submit">Ajouter</button>
      </form>
    </div>

    <div class="card">
      <h2>💡 Recommandations</h2>
      ${recommendations.map(item => `
        <div class="item vertical">
          <div class="row">
            <strong>${escapeHTML(item.title)}</strong>
            <button class="icon-btn add-rec" data-title="${encodeURIComponent(item.title)}">+</button>
          </div>
          <small>${escapeHTML(item.author)} · ${escapeHTML(item.reason)}</small>
        </div>
      `).join('') || '<p class="muted">Toutes les recommandations sont déjà dans ta bibliothèque.</p>'}
    </div>

    <div class="card">
      <h2>📖 Bibliothèque</h2>
      ${data.books.map(book => {
        const progress = bookProgress(book);

        return `
          <div class="item vertical">
            <div class="row">
              <strong>${escapeHTML(book.title)}</strong>
              <button class="icon-btn danger book-delete" data-id="${book.id}">✕</button>
            </div>

            <small>
              ${escapeHTML(book.author || 'Auteur inconnu')}
              ${(book.tags || []).length ? ` · ${escapeHTML(book.tags.join(', '))}` : ''}
            </small>

            <div class="book-controls">
              <select class="book-status" data-id="${book.id}">
                <option value="to-read" ${selected('to-read', book.status)}>À lire</option>
                <option value="reading" ${selected('reading', book.status)}>En cours</option>
                <option value="finished" ${selected('finished', book.status)}>Terminé</option>
              </select>

              <input class="book-current" type="number" min="0" value="${book.current}" data-id="${book.id}">
              <input class="book-total" type="number" min="0" value="${book.total || 0}" data-id="${book.id}">
            </div>

            <div class="progress">
              <span style="width:${progress}%"></span>
            </div>

            <small>${progress}% · page ${book.current}/${book.total || '?'}</small>
          </div>
        `;
      }).join('') || '<p class="muted">Aucun livre.</p>'}
    </div>
  `;

  $('#book-form').addEventListener('submit', addBookHandler);

  $$('.book-status').forEach(select => {
    select.onchange = () => {
      const book = data.books.find(b => b.id === select.dataset.id);
      if (!book) return;

      book.status = select.value;

      if (book.status === 'finished' && book.total) {
        book.current = book.total;
      }

      saveData();
      renderApp();
    };
  });

  $$('.book-current').forEach(input => {
    input.onchange = () => {
      const book = data.books.find(b => b.id === input.dataset.id);
      if (!book) return;

      book.current = Number(input.value) || 0;

      if (book.total && book.current >= book.total) {
        book.status = 'finished';
      } else if (book.current > 0 && book.status === 'to-read') {
        book.status = 'reading';
      }

      saveData();
      renderApp();
    };
  });

  $$('.book-total').forEach(input => {
    input.onchange = () => {
      const book = data.books.find(b => b.id === input.dataset.id);
      if (!book) return;

      book.total = Number(input.value) || 0;
      saveData();
      renderApp();
    };
  });

  $$('.book-delete').forEach(button => {
    button.onclick = () => {
      data.books = data.books.filter(b => b.id !== button.dataset.id);
      saveData();
      renderApp();
    };
  });

  $$('.add-rec').forEach(button => {
    button.onclick = () => {
      const title = decodeURIComponent(button.dataset.title);
      const catalogItem = data.catalog.find(item => item.title === title);

      if (!catalogItem) return;

      data.books.push({
        id: uid(),
        title: catalogItem.title,
        author: catalogItem.author,
        status: 'to-read',
        current: 0,
        total: catalogItem.pages || 200,
        tags: catalogItem.tags || []
      });

      saveData();
      renderApp();
    };
  });
}

function renderWeek(main) {
  const start = startOfWeek(new Date());
  const days = [...Array(7)].map((_, i) => toISODate(addDays(start, i)));
  const today = todayISO();

  main.innerHTML = `
    <div class="card">
      <h2>📅 Semaine</h2>

      <form id="task-form" class="form-grid">
        <input id="task-title" class="full" placeholder="Ajouter une tâche à la semaine" required>
        <input id="task-due" type="date" value="${today}">
        <select id="task-category">
          <option>Général</option>
          <option>Études</option>
          <option>Natation</option>
          <option>Lecture</option>
          <option>Autre</option>
        </select>
        <button type="submit">Ajouter</button>
      </form>
    </div>

    ${days.map(date => {
      const dayTasks = data.tasks.filter(t => t.due === date);
      const dayDeadlines = data.deadlines.filter(d => d.due === date);
      const daySwims = data.swimSessions.filter(s => s.date === date);
      const dayStudies = data.studySessions.filter(s => s.date === date);

      const hasItems = dayTasks.length + dayDeadlines.length + daySwims.length + dayStudies.length > 0;

      return `
        <div class="card day ${date === today ? 'today' : ''}">
          <h3>${formatDate(date)}</h3>

          ${hasItems ? '' : '<p class="muted">Rien de prévu.</p>'}

          ${dayTasks.map(taskItem).join('')}
          ${dayDeadlines.map(deadlineItem).join('')}
          ${daySwims.map(swimItem).join('')}
          ${dayStudies.map(studyItem).join('')}
        </div>
      `;
    }).join('')}
  `;

  $('#task-form').addEventListener('submit', addTaskHandler);
  attachTaskListeners(main);
  attachDeadlineListeners(main);
}

renderApp();