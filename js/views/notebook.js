import { db } from '../db.js';
import { parseTopicOutline } from '../topicOutline.js';
const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const renderOutlineHtml = (nodes) =>
  nodes
    .map((n) => {
      const title = `${n.numbering ? `${n.numbering}. ` : ''}${escapeHtml(n.text)}`;
      if (n.kind === 'heading')
        return `<h2>${title}</h2>${n.children.length ? `<ul>${renderOutlineHtml(n.children)}</ul>` : ''}`;
      if (n.kind === 'paragraph') return `<p>${title}</p>`;
      return `<li>${title}${n.children.length ? `<ul>${renderOutlineHtml(n.children)}</ul>` : ''}</li>`;
    })
    .join('');

export function mountNotebook(container, currentSubject) {
  const title = container.querySelector('#note-title');
  const editor = container.querySelector('#ws-notes-editor');
  let saveTimer,
    notesDirty = false;
  const documentTopic = () => db.getTopics(currentSubject.id).find((t) => t.kind === 'document');
  const status = container.querySelector('#ws-notes-status');
  const restore = document.createElement('button');
  restore.className = 'btn btn-ghost btn-sm';
  restore.textContent = 'Restore previous save';
  container.querySelector('.note-head .desk-menu>div').append(restore);
  const recoveryKey = (id) => (globalThis.axiomScope || '') + 'axiom-note-backup-' + id;
  function backup() {
    try {
      return JSON.parse(sessionStorage.getItem(recoveryKey(documentTopic()?.id)));
    } catch {
      return null;
    }
  }
  restore.disabled = !backup();
  function persistNotes() {
    if (!notesDirty) return;
    clearTimeout(saveTimer);
    const existing = documentTopic();
    const record = {
      subjectId: currentSubject.id,
      kind: 'document',
      name: title.value.trim() || 'Study notes',
      content: editor.innerHTML,
      depth: 0,
    };
    if (existing) {
      try {
        sessionStorage.setItem(
          recoveryKey(existing.id),
          JSON.stringify({ name: existing.name, content: existing.content }),
        );
        restore.disabled = false;
      } catch {
        restore.disabled = true;
      }
      db.updateTopic(existing.id, record);
    } else db.addTopic(record);
    notesDirty = Boolean(db.lastSaveError);
    status.textContent = notesDirty ? 'Save failed' : 'Saved';
    if (notesDirty)
      window.showToast?.('Local storage is full or unavailable. Export your notes before leaving.');
  }
  restore.onclick = () => {
    const saved = backup();
    if (!saved || !confirm('Restore the previous save from this tab?')) return;
    title.value = saved.name;
    editor.innerHTML = saved.content;
    notesDirty = true;
    persistNotes();
  };
  editor.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && getSelection()?.anchorNode?.parentElement?.closest('li')) {
      event.preventDefault();
      document.execCommand(event.shiftKey ? 'outdent' : 'indent');
    }
  });
  editor?.addEventListener('input', () => {
    notesDirty = true;
    container.querySelector('#ws-notes-status').textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNotes, 350);
  });
  editor?.addEventListener('blur', persistNotes);
  container.querySelectorAll('[data-format]').forEach((button) =>
    button.addEventListener('click', () => {
      editor?.focus();
      document.execCommand(button.dataset.format, false, button.dataset.value || null);
    }),
  );
  const checklistButton = container.querySelector('#ws-checklist-toggle');
  const setChecklistMode = (enabled) => {
    if (!editor || !checklistButton) return;
    checklistButton.setAttribute('aria-pressed', String(enabled));
    checklistButton.classList.toggle('active', enabled);
    editor.classList.toggle('ws-checklist-mode', enabled);
    editor.querySelectorAll('li').forEach((li) => {
      li.classList.toggle('ws-check-item', enabled);
      let marker = li.querySelector(':scope > [data-note-check]');
      if (enabled && !marker) {
        marker = document.createElement('span');
        marker.className = 'ws-note-check';
        marker.dataset.noteCheck = '';
        marker.contentEditable = 'false';
        marker.setAttribute('role', 'checkbox');
        marker.setAttribute('aria-checked', String(li.classList.contains('is-checked')));
        marker.tabIndex = 0;
        li.prepend(marker);
      }
      if (!enabled && marker) marker.remove();
    });
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  };
  if (editor && checklistButton) {
    const hasChecklist = !!editor.querySelector('li.ws-check-item');
    checklistButton.setAttribute('aria-pressed', String(hasChecklist));
    editor.classList.toggle('ws-checklist-mode', hasChecklist);
  }
  checklistButton?.addEventListener('click', () => {
    editor?.focus();
    setChecklistMode(checklistButton.getAttribute('aria-pressed') !== 'true');
  });
  const checklistMenu = container.querySelector('#ws-checklist-menu'),
    checklistMenuToggle = container.querySelector('.ws-checklist-menu-toggle');
  checklistMenuToggle?.addEventListener('click', () => {
    const open = checklistMenuToggle.getAttribute('aria-expanded') !== 'true';
    checklistMenuToggle.setAttribute('aria-expanded', String(open));
    checklistMenu.hidden = !open;
  });
  checklistMenu?.addEventListener('click', (event) => {
    const action = event.target.closest('[data-checklist-action]')?.dataset.checklistAction;
    if (!action) return;
    editor?.focus();
    setChecklistMode(action === 'on');
    checklistMenu.hidden = true;
    checklistMenuToggle?.setAttribute('aria-expanded', 'false');
  });
  editor?.addEventListener('click', (event) => {
    const marker = event.target.closest('[data-note-check]');
    if (!marker || !editor.contains(marker)) return;
    event.preventDefault();
    const item = marker.parentElement;
    item.classList.toggle('is-checked');
    marker.setAttribute('aria-checked', String(item.classList.contains('is-checked')));
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  });
  editor?.addEventListener('keydown', (event) => {
    const marker = event.target.closest('[data-note-check]');
    if (marker && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      marker.click();
    }
  });
  container.querySelector('#ws-add-topic')?.addEventListener('click', () => {
    editor?.focus();
    document.execCommand('insertHTML', false, '<h2>New topic</h2><ul><li>Subtopic</li></ul>');
  });
  container.querySelector('#ws-import-outline')?.addEventListener('click', () => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal ws-import-dialog';
    dialog.innerHTML =
      '<form method="dialog"><h3>Import study outline</h3><textarea rows="9" placeholder="Paste numbered headings, bullets, or notes"></textarea><div class="ws-import-preview" hidden></div><div class="modal-footer"><button type="button" data-clear>Clear</button><button value="cancel">Cancel</button><button type="button" data-preview>Preview</button><button type="button" data-add-entry hidden>+ Add entry</button><button type="button" data-import hidden>Append to notes</button></div></form>';
    document.body.append(dialog);
    dialog.showModal();
    const input = dialog.querySelector('textarea'),
      preview = dialog.querySelector('.ws-import-preview');
    let parsed = [];
    dialog.querySelector('[data-clear]').onclick = () => {
      input.value = '';
      preview.hidden = true;
      dialog.querySelector('[data-import]').hidden = true;
    };
    const atPath = (path) =>
      path
        .split('.')
        .map(Number)
        .reduce((nodes, i) => nodes?.[i], parsed);
    const drawPreview = () => {
      const draw = (nodes, path = '') =>
        nodes
          .map((n, i) => {
            const key = path ? `${path}.${i}` : `${i}`;
            return `<div class="ws-preview-entry" style="--depth:${n.depth || 0}"><label><input data-edit-entry="${key}" value="${escapeHtml(`${n.numbering ? n.numbering + '. ' : ''}${n.text}`)}"></label><button type="button" data-move="${key}" data-dir="-1" aria-label="Move up">↑</button><button type="button" data-move="${key}" data-dir="1" aria-label="Move down">↓</button><button type="button" data-indent="${key}" data-dir="-1" aria-label="Outdent">←</button><button type="button" data-indent="${key}" data-dir="1" aria-label="Indent">→</button><button type="button" data-remove-entry="${key}" aria-label="Delete entry">×</button></div>${draw(n.children, key)}`;
          })
          .join('');
      preview.innerHTML = draw(parsed);
    };
    dialog.querySelector('[data-preview]').onclick = () => {
      parsed = parseTopicOutline(input.value);
      preview.hidden = false;
      drawPreview();
      dialog.querySelector('[data-import]').hidden = !parsed.length;
      dialog.querySelector('[data-add-entry]').hidden = false;
    };
    dialog.querySelector('[data-add-entry]').onclick = () => {
      parsed.push({ text: 'New entry', kind: 'heading', depth: 0, numbering: '', children: [] });
      drawPreview();
    };
    preview.addEventListener('input', (e) => {
      const el = e.target.closest('[data-edit-entry]');
      if (el) {
        const node = atPath(el.dataset.editEntry);
        if (node) {
          const value = el.value;
          const match = value.match(/^([\w.]+)\.?\s+(.*)$/);
          if (match) {
            node.numbering = match[1];
            node.text = match[2];
          } else {
            node.numbering = '';
            node.text = value;
          }
        }
      }
    });
    preview.addEventListener('click', (e) => {
      const remove = e.target.closest('[data-remove-entry]');
      if (remove) {
        const path = remove.dataset.removeEntry.split('.').map(Number),
          i = path.pop(),
          arr = path.reduce((nodes, n) => nodes[n].children, parsed);
        arr.splice(i, 1);
        drawPreview();
        return;
      }
      const button = e.target.closest('[data-indent],[data-move]');
      if (!button) return;
      const path = button.dataset.indent || button.dataset.move,
        parts = path.split('.').map(Number),
        i = parts.pop(),
        siblings = parts.reduce((nodes, n) => nodes[n].children, parsed),
        item = siblings[i],
        dir = Number(button.dataset.dir);
      if (button.hasAttribute('data-move')) {
        const j = i + dir;
        if (j >= 0 && j < siblings.length) [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
      } else if (dir === 1 && i > 0) {
        siblings.splice(i, 1);
        siblings[i - 1].children.push(item);
      } else if (dir === -1 && parts.length) {
        siblings.splice(i, 1);
        const parentIndex = parts.pop(),
          parentSiblings = parts.reduce((nodes, n) => nodes[n].children, parsed);
        parentSiblings.splice(parentIndex + 1, 0, item);
      }
      drawPreview();
    });
    dialog.querySelector('[data-import]').onclick = () => {
      const html = renderOutlineHtml(parsed);
      editor.focus();
      document.execCommand('insertHTML', false, html);
      if (checklistButton?.getAttribute('aria-pressed') === 'true')
        editor.querySelectorAll('li:not(.ws-check-item)').forEach((li) => {
          li.classList.add('ws-check-item');
          const marker = document.createElement('span');
          marker.className = 'ws-note-check';
          marker.dataset.noteCheck = '';
          marker.contentEditable = 'false';
          marker.setAttribute('role', 'checkbox');
          marker.setAttribute('aria-checked', 'false');
          marker.tabIndex = 0;
          li.prepend(marker);
        });
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      dialog.close();
    };
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
  });
  title.value = documentTopic()?.name || 'Study notes';
  title.oninput = () => editor.dispatchEvent(new Event('input'));
  window.addEventListener('pagehide', persistNotes);
  return () => {
    window.removeEventListener('pagehide', persistNotes);
    persistNotes();
    clearTimeout(saveTimer);
  };
}
