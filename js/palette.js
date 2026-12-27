import { db } from './db.js';
import { showCreateTaskModal, showEditTaskModal } from './views/tasksView.js';

export function mountPalette(router) {
  const links = [...document.querySelectorAll('#desktop-navigation .nav-item')];
  for (const a of links) a.title = a.getAttribute('aria-label') || a.textContent.trim();
  const dialog = document.createElement('dialog');
  dialog.className = 'modal palette';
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
    function add(label, run, extra = '') {
      entries.push({ label, run, search: (label + ' ' + extra).toLowerCase() });
    }
    add('New task', () => showCreateTaskModal(() => router.handleRoute()));
    links.forEach((a) => add(a.title, () => go(a.hash)));
    add('Mind map', () => go('#mind'));
    for (const s of db.getSubjects()) {
      add('Study · ' + s.name, () => go('#subjects', s.id), s.code);
      const note = db.getTopics(s.id).find((n) => n.kind === 'document');
      add(
        'Notes · ' + s.name,
        () => go('#subjects', s.id, null, true),
        [s.code, note?.name, note?.content?.replace(/<[^>]+>/g, ' ')].join(' '),
      );
    }
    for (const event of db.getExams()) {
      const subject = db.getSubjectById(event.subjectId);
      add(
        'Event · ' + event.title,
        () => go('#calendar?edit=1&exam=' + encodeURIComponent(event.id)),
        [event.date, subject?.name, subject?.code].join(' '),
      );
    }
    for (const t of db.getTasks())
      add('Task · ' + t.title, () => showEditTaskModal(t, () => router.handleRoute()));
    for (const r of db.getResources())
      add('Resource · ' + r.title, () =>
        r.subjectId ? go('#subjects', r.subjectId, r.id) : go('#resources'),
      );
    function filter() {
      list.replaceChildren();
      for (const result of entries.filter((e) => e.search.includes(input.value.toLowerCase().trim()))) {
        const b = document.createElement('button');
        b.className = 'btn btn-ghost';
        b.textContent = result.label;
        b.onclick = () => {
          dialog.close();
          result.run();
        };
        list.append(b);
      }
      if (!list.children.length) list.textContent = 'No matches';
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
  search.onclick = open;
  links[0].before(search);
}
