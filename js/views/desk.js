import { db } from '../db.js';
import { timer } from '../timer.js';
import { showCreateTaskModal, showEditTaskModal } from './tasksView.js';

const icons = {
  Resources: 'M3 6V4h6l3 3h9v13H3V6Z',
  Tasks: 'M5 4h14v16H5z M8 9l2 2 5-5 M9 16h6',
  Focus: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  Options: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  Settings: 'M10 2h4l.5 2.5 2 .9 2.2-1.4 2.3 2.4-1.4 2.1.9 2 2.5.5v3l-2.5.5-.9 2 1.4 2.1-2.3 2.4-2.2-1.4-2 .9-.5 2.5h-4l-.5-2.5-2-.9-2.2 1.4L3 18.6l1.4-2.1-.9-2L1 14v-3l2.5-.5.9-2L3 6.4 5.3 4l2.2 1.4 2-.9ZM15.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  Document: 'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h5',
  Notebook: 'M5 3h14v18H5zM3 8h4m-4 4h4m-4 4h4m3-8h6m-6 4h5',
  Break: 'M3 9h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5ZM17 10h2a3 3 0 0 1 0 6h-2M7 3v3m5-3v3',
  Keyboard: 'M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  Notes: 'M3 4h18v16H3zM14 4v16',
  Navigation: 'M3 5h18M3 12h18M3 19h18',
  Back: 'M20 12H4m7-7-7 7 7 7',
};
function glyph(name) {
  return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
function icon(name) {
  return `<button class="tool" title="${name}" aria-label="${name}" data-tool="${name}">${glyph(name)}</button>`;
}
function action(label, run) {
  const button = document.createElement('button');
  button.className = 'btn btn-ghost btn-sm';
  button.textContent = label;
  button.onclick = run;
  return button;
}
function menu(label, symbol = 'Options') {
  const details = document.createElement('details');
  details.className = 'desk-menu';
  details.innerHTML = `<summary>${glyph(symbol)}</summary><div></div>`;
  details.firstChild.title = label;
  details.firstChild.setAttribute('aria-label', label);
  details.onclick = (e) => {
    if (e.target.closest('button')) details.open = false;
  };
  return details;
}
export function mountDesk(container, ctx) {
  const { currentSubject: subject, activeResource: resource, deskState: state } = ctx;
  const $ = (selector) => container.querySelector(selector);
  const root = $('.ws-container'),
    layout = $('#ws-reader-layout'),
    bar = $('.ws-top-strip');
  const controller = new AbortController(),
    { signal } = controller;
  const mobile = matchMedia('(max-width: 720px)'),
    wide = matchMedia('(min-width: 1120px)');
  const subjectSelect = $('#ws-subject-dropdown'),
    add = $('#ws-add-subject'),
    start = $('#ws-btn-start-pause');

  bar.innerHTML =
    icon('Back') + icon('Navigation') +
    '<span class="desk-title"></span><div class="desk-timer" role="group" aria-label="Study timer"><button class="tool" id="desk-time" title="Timer settings" aria-controls="ws-panel-timer">' + glyph('Settings') + '<bdi id="desk-countdown"></bdi></button></div>' +
    icon('Notes') +
    icon('Focus') +
    icon('Options');
  const tool = (name) => $('[data-tool="' + name + '"]');
  $('.desk-title').before(subjectSelect);
  $('.desk-title').textContent = resource ? ' /  ' + resource.title : '';
  $('.desk-title').title = resource?.title || '';
  $('#desk-time').after(start);
  const previous = history.state?.from;
  const destination = [...document.querySelectorAll('#desktop-navigation a')].find(link => link.hash === '#' + previous);
  tool('Back').title = 'Back to ' + (destination?.title || (previous ? 'previous page' : 'Dashboard'));
  tool('Back').setAttribute('aria-label', tool('Back').title);
  tool('Navigation').setAttribute('aria-haspopup', 'dialog');
  tool('Back').onclick = () => {
    if (previous && previous !== 'subjects') history.back();
    else location.replace('#dashboard');
  };
  layout.insertAdjacentHTML(
    'afterbegin',
    '<nav class="desk-rail">' +
      icon('Resources') +
      icon('Tasks') +
      '</nav><aside class="desk-drawer" hidden><header><strong></strong><button class="tool" id="pin">Pin</button><button class="tool" id="dismiss" aria-label="Close drawer">×</button></header></aside>',
  );
  for (const name of ['Resources', 'Tasks', 'Focus', 'Notes', 'Options']) {
    const label = document.createElement('span');
    label.textContent = name;
    tool(name).append(label);
  }
  const drawer = $('.desk-drawer');
  drawer.insertAdjacentHTML(
    'beforeend',
    '<section id="desk-tasks"></section><section id="desk-options"><label>Layout<select id="desk-view"><option value="split">Split view</option><option value="material">Material only</option><option value="notes">Notes only</option></select></label><label><input type="checkbox" id="reverse"> Notes on the left</label><label>Notes size<input type="range" min="14" max="22" id="reading"></label><details><summary>' + glyph('Keyboard') + 'Keyboard shortcuts</summary>\\ · Toggle notes<br>Esc · Close panel or exit focus<br>Ctrl / ⌘ B, I, U · Format</details></section>',
  );
  const panels = {
    Resources: $('#ws-panel-resources'),
    Tasks: $('#desk-tasks'),
    Timer: $('#ws-panel-timer'),
    Options: $('#desk-options'),
  };
  drawer.append(panels.Resources, panels.Timer);
  panels.Options.append(
    add,
    action('Reset layout', () => {
      for (const k of ['view', 'reverse', 'reading', 'pin']) localStorage.removeItem('desk-' + k);
      localStorage.removeItem('axiom_reader_sidebar_width');
      layout.style.removeProperty('--ws-sidebar-width');
      state.focus = false;
      state.view = null;
      state.pin = false;
      show(null);
      arrange();
    }),
  );
  state.pin ??= localStorage.getItem('desk-pin') === '1';
  let opened, trigger;
  function arrange() {
    let view = state.view || localStorage.getItem('desk-view') || 'split';
    if (mobile.matches && view === 'split') view = 'material';
    root.dataset.view = view;
    $('#desk-view').value = view;
    $('#desk-view').firstElementChild.disabled = mobile.matches;
    tool('Notes').setAttribute('aria-pressed', String(view !== 'material'));
    root.classList.toggle('reverse', ($('#reverse').checked = localStorage.getItem('desk-reverse') === '1'));
    $('#reading').value = localStorage.getItem('desk-reading') || 16;
    root.style.setProperty('--reading', $('#reading').value + 'px');
    document.body.classList.toggle('immersed', !!state.focus);
    tool('Focus').title = state.focus ? 'Exit Focus Mode' : 'Focus Mode';
    tool('Focus').setAttribute('aria-pressed', String(!!state.focus));
    tool('Notes').title = view === 'material' ? 'Show notes' : view === 'notes' ? 'Show materials' : 'Hide notes';
    tool('Notes').setAttribute('aria-label', tool('Notes').title);
    tool('Focus').querySelector('span').textContent = state.focus ? 'Exit focus' : 'Focus';
    tool('Notes').querySelector('span').textContent = view === 'notes' ? 'Materials' : 'Notes';
    tool('Focus').setAttribute('aria-label', tool('Focus').title);
    if (!opened || drawer.classList.contains('pinned')) show(null);
    requestAnimationFrame(() => {
      if (!signal.aborted && $('#ws-pdf-viewport')) ctx.refitPdf();
    });
  }
  function view(value) {
    state.view = value;
    if (!mobile.matches) localStorage.setItem('desk-view', value);
    arrange();
  }
  const divider = $('#ws-divider');
  divider.tabIndex = 0;
  divider.onpointerdown = (e) => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    divider.setPointerCapture(e.pointerId);
    const initial = $('#ws-sidebar').clientWidth;
    divider.onpointermove = (move) => {
      const delta = (e.clientX - move.clientX) * ($('#reverse').checked ? -1 : 1);
      layout.style.setProperty(
        '--ws-sidebar-width',
        Math.max(280, Math.min(layout.clientWidth * 0.46, initial + delta)) + 'px',
      );
    };
    divider.onlostpointercapture = () => {
      divider.onpointermove = null;
      localStorage.setItem('axiom_reader_sidebar_width', layout.style.getPropertyValue('--ws-sidebar-width'));
      arrange();
    };
  };
  divider.setAttribute('aria-label', 'Notes width');
  divider.setAttribute('aria-orientation', 'vertical');
  divider.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const delta = (e.key === 'ArrowLeft' ? 20 : -20) * ($('#reverse').checked ? -1 : 1);
    const width =
      Math.max(280, Math.min(layout.clientWidth * 0.46, $('#ws-sidebar').clientWidth + delta)) + 'px';
    layout.style.setProperty('--ws-sidebar-width', width);
    localStorage.setItem('axiom_reader_sidebar_width', width);
    arrange();
  };
  function material() {
    if (root.dataset.view === 'notes') view(mobile.matches ? 'material' : 'split');
    show(null);
  }
  function toggle() {
    view(root.dataset.view === 'material' ? (mobile.matches ? 'notes' : 'split') : 'material');
  }
  tool('Notes').onclick = toggle;
  tool('Focus').onclick = () => {
    state.focus = !state.focus;
    show(null);
    arrange();
  };
  $('#desk-view').onchange = (e) => {
    view(e.target.value);
    show(null);
  };
  $('#reverse').onchange = (e) => {
    localStorage.setItem('desk-reverse', +e.target.checked);
    arrange();
  };
  $('#reading').oninput = (e) => {
    localStorage.setItem('desk-reading', e.target.value);
    arrange();
  };
  function show(name) {
    if (layout.classList.contains('ws-focus-fullscreen')) return;
    const pinned = state.pin && wide.matches && !state.focus;
    opened = name || (pinned ? 'Resources' : null);
    drawer.classList.toggle('pinned', pinned && opened === 'Resources');
    drawer.hidden = !opened;
    $('#pin').hidden = !wide.matches || opened !== 'Resources';
    $('#pin').textContent = pinned ? 'Unpin' : 'Pin';
    $('.desk-drawer strong').textContent = opened === 'Resources' ? 'Subject resources' : opened || '';
    for (const [key, panel] of Object.entries(panels)) {
      panel.hidden = opened !== key;
      (tool(key) || $('#desk-time')).setAttribute('aria-expanded', String(opened === key));
    }
    if (opened === 'Tasks') tasks();
    if (opened === 'Timer') ctx.durationPicker.sync();
  }
  for (const name in panels) {
    const btn = tool(name) || $('#desk-time');
    btn.onclick = () => {
      trigger = btn;
      show(opened === name ? null : name);
      if (opened) $('#dismiss').focus();
    };
  }
  $('#pin').onclick = () => {
    state.pin = !state.pin;
    localStorage.setItem('desk-pin', +state.pin);
    show('Resources');
    arrange();
  };
  $('#dismiss').onclick = () => {
    if (drawer.classList.contains('pinned')) $('#pin').click();
    show(null);
    trigger?.focus();
  };
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target.closest('dialog')) return;
      for (const d of root.querySelectorAll('details[open]')) if (!d.contains(e.target)) d.open = false;
      if (
        opened &&
        !drawer.classList.contains('pinned') &&
        !e.target.closest('.desk-drawer,.desk-rail,.ws-top-strip')
      )
        show(null);
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        const menu = root.querySelector('details[open]');
        if (menu) menu.open = false;
        else if (opened && !drawer.classList.contains('pinned')) {
          show(null);
          trigger?.focus();
        } else if (state.focus) tool('Focus').click();
      }
      if (e.key === '\\' && !e.target.closest('input,textarea,select,[contenteditable]')) toggle();
    },
    { signal },
  );
  for (const query of [mobile, wide]) query.addEventListener('change', arrange, { signal });
  const breakControls = document.createElement('details');
  breakControls.innerHTML =
    '<summary>' + glyph('Break') + 'Break timer</summary><label>Minutes<input type="number" min="1" max="60" value="5"></label>';
  const minutes = breakControls.querySelector('input');
  minutes.value = localStorage.getItem('desk-break') || 5;
  let breakTick;
  const rest = action('Start break', () => {
    if (state.until) {
      state.until = null;
    } else if (minutes.reportValidity() && minutes.value) {
      if (timer.state === 'running') timer.pause();
      localStorage.setItem('desk-break', minutes.value);
      state.until = Date.now() + Number(minutes.value) * 60000;
    }
    updateBreak();
    sync();
  });
  function updateBreak() {
    clearTimeout(breakTick);
    if (!state.until) return (rest.textContent = 'Start break');
    const left = Math.ceil((state.until - Date.now()) / 1000);
    if (left <= 0 || timer.state === 'running') {
      if (left <= 0) window.showToast?.('Break complete');
      state.until = null;
      rest.textContent = 'Start break';
    } else {
      breakTick = setTimeout(() => { updateBreak(); sync(); }, 1000);
      rest.textContent = 'End break · ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }
  }
  breakControls.append(rest);
  panels.Timer.append(breakControls);
  signal.addEventListener('abort', () => clearTimeout(breakTick));
  const taskSelect = document.createElement('select');
  taskSelect.setAttribute('aria-label', 'Associated task');
  function refresh() {
    taskSelect.replaceChildren(new Option('No associated task', ''));
    for (const t of db.getTasksBySubject(subject.id))
      if (t.status !== 'completed') taskSelect.add(new Option(t.title, t.id));
    taskSelect.value = timer.selectedTaskId || '';
  }
  refresh();
  taskSelect.onchange = () => timer.setContext(subject.id, null, taskSelect.value);
  const presets = document.createElement('div');
  presets.className = 'timer-presets';
  presets.setAttribute('role', 'group');
  presets.setAttribute('aria-label', 'Study duration presets');
  const durations = [25, 45, 60];
  presets.append(
    ...durations.map((m) =>
      action(m + ' min', () => {
        if (timer.state === 'idle') {
          timer.setDuration(m);
          ctx.durationPicker.sync();
        }
      }),
    ),
  );
  panels.Timer.prepend(presets, taskSelect);
  function tasks() {
    const host = panels.Tasks;
    host.replaceChildren(
      action('+ Add task', () =>
        showCreateTaskModal(() => {
          refresh();
          tasks();
        }, subject.id),
      ),
    );
    const pending = db.getTasks().filter((t) => t.status !== 'completed');
    for (const [label, filter] of [
      ['This subject', (t) => t.subjectId === subject.id],
      [
        'Today',
        (t) =>
          t.subjectId !== subject.id &&
          (t.scheduledDate === db.getTodayDate() || db.getTaskDeadlineStatus(t) === 'due_today'),
      ],
      [
        'Upcoming',
        (t) =>
          t.subjectId !== subject.id &&
          t.deadline > db.getTodayDate() &&
          t.scheduledDate !== db.getTodayDate(),
      ],
    ]) {
      const list = pending
        .filter(filter)
        .sort((a, b) => (a.deadline || 'z').localeCompare(b.deadline || 'z'));
      if (!list.length) continue;
      const heading = document.createElement('h4');
      heading.textContent = label;
      host.append(heading);
      for (const t of list.slice(0, label === 'Upcoming' ? 5 : undefined)) {
        const row = document.createElement('div'),
          check = document.createElement('input');
        check.type = 'checkbox';
        check.setAttribute('aria-label', 'Complete ' + t.title);
        check.onchange = () => {
          db.updateTask(t.id, { status: 'completed', completedAt: new Date().toISOString() });
          refresh();
          tasks();
        };
        row.append(
          check,
          action(t.title + (t.deadline ? ' · ' + t.deadline.slice(0, 10) : ''), () =>
            showEditTaskModal(t, () => {
              refresh();
              tasks();
            }),
          ),
        );
        if (t.subjectId)
          row.append(
            action('Study', () => {
              if (timer.state !== 'idle')
                return window.showToast?.('Finish or reset your current session first.');
              if (t.subjectId !== subject.id) {
                sessionStorage.setItem('axiom_target_task_id', t.id);
                sessionStorage.setItem('axiom_target_subject_id', t.subjectId);
                ctx.switchSubject();
                return;
              }
              timer.setContext(subject.id, null, t.id);
              refresh();
              start.click();
              show(null);
            }),
          );
        host.append(row);
      }
    }
    host.insertAdjacentHTML('beforeend', '<a href="#tasks">All tasks →</a>');
  }
  function sync() {
    $('#desk-countdown').textContent = state.until
      ? rest.textContent.replace('End break · ', 'Break ')
      : timer.formatTime(true).replace(/^00:(?=\d\d:)/, '');
    $('#desk-time').setAttribute('aria-label', 'Timer settings, ' + $('#desk-countdown').textContent);
    taskSelect.disabled = timer.state !== 'idle';
    durations.forEach((minutes, index) => {
      const button = presets.children[index];
      button.disabled = taskSelect.disabled;
      button.setAttribute('aria-pressed', String(timer.selectedDurationSeconds === minutes * 60));
    });
  }
  setupLibrary();
  setupNotes();
  setupPdf();
  updateBreak();
  arrange();
  return {
    sync,
    material,
    destroy() {
      controller.abort();
      document.body.classList.remove('immersed');
    },
  };

  function replacePdf(r) {
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = '.pdf';
    file.onchange = () => {
      if (file.files[0] && confirm('Replace ' + r.title + ' with ' + file.files[0].name + '?'))
        ctx.replacePdf(r, file.files[0]);
    };
    file.click();
  }
  function setupLibrary() {
    const host = panels.Resources;
    host.removeAttribute('data-collapsed');
    host.insertAdjacentHTML(
      'afterbegin',
      '<select aria-label="Folder"></select>',
    );
    const filter = host.querySelector('select');
    const folders = db.getResourceFolders().filter((f) => !f.subjectId || f.subjectId === subject.id);
    filter.add(new Option('All folders', ''));
    filter.add(new Option('Recent', 'recent'));
    folders.forEach((f) => filter.add(new Option(f.title, f.id)));
    const cards = [...host.querySelectorAll('.ws-resource-card')];
    const byId = new Map(ctx.subjectResources.map((r) => [String(r.id), r]));
    const lookup = (card) => byId.get(card.dataset.resourceId);
    const recent = [...cards].sort(
      (a, b) =>
        Number(lookup(b).id === resource?.id) - Number(lookup(a).id === resource?.id) ||
        String(lookup(b).lastOpenedAt || lookup(b).createdAt || '').localeCompare(
          String(lookup(a).lastOpenedAt || lookup(a).createdAt || ''),
        ),
    );
    filter.onchange = () =>
      recent.forEach((card, i) => {
        const r = lookup(card);
        card.hidden = filter.value === 'recent' ? i >= 5 : !!filter.value && filter.value !== r.folderId;
        card.style.order = filter.value === 'recent' ? i : '';
      });
    for (const card of cards) {
      const r = lookup(card),
        more = menu('Manage ' + r.title),
        footer = card.querySelector('.ws-resource-footer');
      const move = document.createElement('select');
      move.setAttribute('aria-label', 'Move to folder');
      move.add(new Option('No folder', ''));
      folders.forEach((f) => move.add(new Option(f.title, f.id)));
      move.value = r.folderId || '';
      move.onchange = () => {
        db.updateResource(r.id, { folderId: move.value || null });
        more.open = false;
        filter.onchange();
      };
      more.lastChild.append(
        card.querySelector('[data-edit-resource]'),
        move,
        card.querySelector('[data-delete-resource]'),
      );
      if (r.type === 'pdf')
        more.lastChild.lastElementChild.before(action('Replace PDF', () => replacePdf(r)));
      footer.append(more);
    }
    host.append(
      action('+ New folder', () => {
        const name = prompt('Folder name')?.trim();
        if (!name) return;
        const f = db.addResourceFolder(name, subject.id);
        if (f) for (const select of host.querySelectorAll('select')) select.add(new Option(f.title, f.id));
      }),
    );
    const inner = $('.ws-resource-picker-inner');
    inner.before(Object.assign(document.createElement('div'), { className: 'desk-empty' }));
    const empty = $('.desk-empty');
    empty.append(
      action('Open resource', () => show('Resources')),
      action('+ Add resource', () => $('#btn-add-resource').click()),
    );
    inner.hidden = true;
    function addResource() {
      material();
      inner.hidden = false;
      empty.hidden = true;
      ctx.showResourcePicker(true);
    }
    $('#btn-add-resource').onclick = addResource;
    $('#ws-change-resource')?.addEventListener('click', addResource);
    if (!resource) {
      const cancel = $('#ws-resource-cancel');
      cancel.hidden = false;
      cancel.addEventListener('click', () => {
        ctx.showResourcePicker(true);
        inner.hidden = true;
        empty.hidden = false;
      });
    }
  }

  function setupNotes() {
    const panel = $('#ws-panel-outline'),
      editor = $('#ws-notes-editor'),
      tools = $('.ws-notes-toolbar');
    panel.insertAdjacentHTML(
      'afterbegin',
      '<header class="note-head"><input id="note-title" aria-label="Note title" maxlength="150"></header>',
    );
    // The title is managed by the notebook autosave controller.
    const header = $('.note-head'),
      extra = menu('Note options', 'Notebook');
    const format = action('Aa', () => {
      tools.hidden = !tools.hidden;
      tools.style.top = '';
      tools.style.left = '';
      tools.classList.remove('floating');
    });
    format.title = 'Formatting';
    format.setAttribute('aria-label', format.title);
    $('#ws-notes-status').setAttribute('role', 'status');
    header.append($('#ws-notes-status'), format, extra);
    extra.lastChild.append(
      $('#ws-import-outline'),
      $('#ws-add-topic'),
      action('Export notes', () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([editor.innerText], { type: 'text/plain' }));
        a.download = $('#note-title').value + '.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }),
    );
    $('.ws-notes-actions').remove();
    tools.hidden = true;
    tools.onmousedown = (e) => e.preventDefault();
    const exec = (cmd, value) => {
      editor.focus();
      document.execCommand(cmd, false, value);
    };
    tools.append(
      action('Link', () => {
        const url = prompt('https://');
        if (/^https?:\/\//i.test(url)) exec('createLink', url);
      }),
      action('Highlight', () => exec('hiliteColor', '#665080')),
    );
    for (const cmd of ['undo', 'redo', 'indent', 'outdent', 'removeFormat'])
      extra.lastChild.append(action(cmd === 'removeFormat' ? 'Clear formatting' : cmd, () => exec(cmd)));
    const labels = {
      bold: 'Bold', italic: 'Italic', underline: 'Underline', formatBlock: 'Heading',
      insertUnorderedList: 'Bullet list', insertOrderedList: 'Numbered list',
    };
    for (const button of tools.querySelectorAll('[data-format]')) {
      button.title = labels[button.dataset.format] || button.textContent;
      button.setAttribute('aria-label', button.title);
    }
    editor.onscroll = () => {
      if (tools.classList.contains('floating')) tools.hidden = true;
    };
    document.addEventListener(
      'selectionchange',
      () => {
        const sel = getSelection();
        if (
          !sel.rangeCount ||
          sel.isCollapsed ||
          !editor.contains(sel.anchorNode) ||
          !editor.contains(sel.focusNode)
        ) {
          if (tools.classList.contains('floating')) tools.hidden = true;
          return;
        }
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        tools.hidden = false;
        tools.classList.add('floating');
        tools.style.left = Math.max(8, Math.min(innerWidth - tools.offsetWidth - 8, rect.left)) + 'px';
        tools.style.top = Math.max(8, rect.top - tools.offsetHeight - 6) + 'px';
      },
      { signal },
    );
    const isPdf = $('#ws-pdf-page-num');
    if (isPdf || ctx.video()?.position)
      extra.lastChild.prepend(
        action(isPdf ? 'Insert page link' : 'Insert timestamp', () => {
          const n = isPdf ? ctx.page() : ctx.video().position();
          const label = isPdf ? 'Page ' + n : Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
          const a = document.createElement('a');
          a.href = '#subjects';
          a.dataset.source = resource.id;
          a.dataset.position = n;
          a.textContent = resource.title + ' · ' + label;
          exec('insertHTML', a.outerHTML + '&nbsp;');
        }),
      );
    function jump(n) {
      if (isPdf) {
        isPdf.value = n;
        isPdf.dispatchEvent(new Event('change'));
      } else ctx.video()?.seek(n);
    }
    editor.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-source]');
      if (!a) return;
      e.preventDefault();
      material();
      const r = ctx.subjectResources.find((r) => r.id === a.dataset.source);
      if (!r) return window.showToast?.('Resource unavailable');
      if (r.id === resource?.id) jump(+a.dataset.position);
      else {
        state.jump = { id: r.id, n: +a.dataset.position };
        ctx.openResource(r);
      }
    });
    if (state.jump && state.jump.id === resource?.id && (isPdf || ctx.video())) {
      const { n } = state.jump;
      state.jump = null;
      queueMicrotask(() => {
        if (!signal.aborted) jump(n);
      });
    }
  }

  function setupPdf() {
    const bar = $('#ws-pdf-topbar');
    if (!bar) return;
    const more = menu('Document options', 'Document');
    for (const button of bar.querySelectorAll('button[title]')) {
      if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', button.title);
    }
    more.lastChild.append(
      $('#ws-pdf-thumbs-btn'),
      $('#ws-pdf-fit-page-btn'),
      $('#ws-pdf-reset-zoom-btn'),
      action('Rotate', ctx.rotate),
      action('Download', async () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([await ctx.pdf().getData()], { type: 'application/pdf' }));
        a.download = resource.title.replace(/\.pdf$/i, '') + '.pdf';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }),
      action('Replace PDF', () => replacePdf(resource)),
      $('#ws-pdf-close-btn'),
    );
    $('.ws-pdf-upload-btn').hidden = true;
    bar.append(more);
  }
}
