import { db } from '../db.js';

// Derive branches from existing relationships without maintaining a second data model.
export function renderMind(container) {
  container.innerHTML = '<h2>Mind Map</h2><div class="subject-map"></div>';
  const map = container.lastElementChild;
  const resources = db.getResources();
  for (const subject of db.getSubjects()) {
    const branch = document.createElement('section');
    branch.className = 'card';
    function link(label, resource, notes = false) {
      const a = document.createElement('a');
      a.href = '#subjects';
      a.textContent = label;
      a.onclick = () => {
        sessionStorage.setItem('axiom_target_subject_id', subject.id);
        if (resource) sessionStorage.setItem('axiom_target_resource_id', resource.id);
        if (notes) sessionStorage.setItem('axiom_open_notes', '1');
      };
      branch.append(a);
    }
    link(subject.name || subject.code);
    link('Notes', null, true);
    for (const resource of resources) {
      if (resource.subjectId === subject.id) link(resource.title || 'Untitled resource', resource);
    }
    map.append(branch);
  }
  if (!map.children.length) map.innerHTML = '<a href="#subjects">Open Workspace to add your first subject</a>';
}
