import { db } from './db.js';
import { showCreateTaskModal, showEditTaskModal } from './views/tasksView.js';

export function mountPalette(router) {
  const links = [...document.querySelectorAll('#desktop-navigation .nav-item')];
  for (const a of links) a.title = a.getAttribute('aria-label') || a.textContent.trim();
  const dialog = document.createElement('dialog');
  dialog.className = 'modal palette';
  dialog.setAttribute('aria-label', 'Search Axiom Studia');
  dialog.innerHTML =
    '<input type="search" placeholder="Search pages, subjects, tasks, resources and notes" aria-label="Search workspace"><div></div>';
  document.body.append(dialog);
  const input = dialog.firstChild,
    list = dialog.lastChild;
  function go(route, subject, resource, notes) {
    if (subject) sessionStorage.setItem('axiom_target_subject_id', subject);
    if (resource) sessionStorage.setItem('axiom_target_resource_id', resource);
    if (notes) sessionStorage.setItem('axiom_open_notes', '1');
    if (location.hash === route) router.handleRoute();
    else location.hash = route;
  }
  function open() {
    if (document.querySelector('dialog[open]') || document.body.classList.contains('setup-required')) return;
    const entries = [];
    function add(label, run, extra = '', group = 'Action') {
      entries.push({ label, group, run, search: (group + ' ' + label + ' ' + extra).toLowerCase() });
    }
    add('Add task', () => showCreateTaskModal(() => router.handleRoute()));
    add('Add resource', () => go('#resources?add=1'));
    const recent = db.getStudyActivity();
    if (recent?.subjectId && db.getSubjectById(recent.subjectId)) {
      add('Continue studying', () => go('#subjects', recent.subjectId, db.getLastResourceId(recent.subjectId)));
    }
    links.forEach(a => add(a.title, () => go(a.hash), '', 'Page'));
    const subjects = db.getSubjects();
    const subjectNames = new Map(subjects.map(s => [s.id, s.code || s.name]));
    const context = record => [record.title, subjectNames.get(record.subjectId)].filter(Boolean).join(' · ');
    for (const s of subjects) {
      add(s.name, () => go('#subjects', s.id), s.code, 'Subject');
    }
    const notes = new Map();
    for (const topic of db.getTopics()) {
      if (topic.kind === 'document' && !notes.has(topic.subjectId)) notes.set(topic.subjectId, topic);
    }
    for (const s of subjects) {
      const note = notes.get(s.id);
      add(
        [s.name, note?.name].filter(Boolean).join(' · '),
        () => go('#subjects', s.id, null, true),
        [s.code, note?.name, note?.content?.replace(/<[^>]+>/g, ' '), 'notes'].join(' '), 'Notes',
      );
    }
    for (const event of db.getExams()) {
      const subject = db.getSubjectById(event.subjectId);
      add(
        context(event),
        () => go('#calendar?edit=1&exam=' + encodeURIComponent(event.id)),
        [event.date, subject?.name, subject?.code].join(' '), 'Event',
      );
    }
    for (const event of [...db.getAcademicEvents(), ...db.getGradeDeadlines(), ...db.getHolidays()]) {
      const day = (event.startDate || event.date)?.slice(0, 10);
      if (day && event.name) add(event.name, () => go('#calendar?date=' + encodeURIComponent(day)), day, 'Calendar');
    }
    for (const t of db.getTasks())
      add(context(t), () => showEditTaskModal(t, () => router.handleRoute()), t.deadline, 'Task');
    for (const r of db.getResources())
      add(context(r), () =>
        r.subjectId ? go('#subjects', r.subjectId, r.id) : go('#resources'), r.type, 'Resource',
      );
    function filter() {
      list.replaceChildren();
      const query = input.value.toLowerCase().trim();
      for (const result of entries) {
        if (!result.search.includes(query)) continue;
        const b = document.createElement('button');
        b.className = 'btn btn-ghost';
        const group = document.createElement('span');
        group.className = 'result-group';
        group.textContent = result.group + ' · ';
        b.append(group, result.label);
        b.onclick = () => {
          dialog.close();
          result.run();
        };
        list.append(b);
      }
      if (!list.children.length) list.textContent = 'No matches. Try a subject code or a shorter title.';
    }
    input.oninput = filter;
    input.value = '';
    filter();
    dialog.showModal();
    input.focus();
  }
  dialog.onkeydown = (e) => {
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      list.firstElementChild?.click();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      (e.key === 'ArrowDown'
        ? e.target === input
          ? list.firstElementChild
          : e.target.nextElementSibling
        : e.target.previousElementSibling || input
      )?.focus();
    }
  };
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      open();
    }
  });
  const search = document.createElement('button');
  search.className = 'nav-item palette-launch';
  search.title = 'Search (Ctrl / ⌘ K)';
  search.setAttribute('aria-label', search.title);
  search.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><span>Search　 Ctrl K</span>';
  document.getElementById('mobile-search').onclick = open;
  search.onclick = open;
  links[0].before(search);
}
