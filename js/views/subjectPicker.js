import { averageGrade } from '../grading.js';
import { db } from '../db.js';

export function showSubjectPicker(container, enter, addSubject) {
  const current = db.getSubjectsForPeriod();
  const all = db.getSubjects();
  const recent = db.getStudyActivity()?.subjectId;
  const tasks = db.getTasks();
  const grading = db.getGradingSystem();
  const resources = new Map();
  for (const resource of db.getResources()) {
    resources.set(resource.subjectId, (resources.get(resource.subjectId) || 0) + 1);
  }

  container.innerHTML = `
    <section class="subject-picker" aria-labelledby="picker-heading">
      <header>
        <div><p>Workspace</p><h1 id="picker-heading">Choose a subject</h1></div>
        <button class="btn btn-primary" type="button" id="picker-add" aria-label="Add subject">+ Add<span> subject</span></button>
      </header>
      <div class="picker-filters">
        <select aria-label="Academic period"><option value="current">Current term</option><option value="all">All terms</option></select>
      </div>
      <div class="picker-list"></div>
      <p role="status"></p>
      <button type="button" class="btn btn-secondary" id="picker-general">Open general workspace</button>
    </section>`;
  const root = container.querySelector('.subject-picker');
  const period = root.querySelector('select');
  const list = root.querySelector('.picker-list');
  const general = root.querySelector('#picker-general');
  root.querySelector('#picker-add').onclick = addSubject;
  general.hidden = current.length > 0;
  general.onclick = () => enter(null);
  period.hidden = all.length === current.length;
  root.querySelector('.picker-filters').hidden = period.hidden;

  function update() {
    const matches = (period.value === 'all' ? all : current).slice()
      .sort((a, b) => Number(b.id === recent) - Number(a.id === recent) ||
        String(a.name || a.code).localeCompare(b.name || b.code));
    list.replaceChildren();
    for (const subject of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.chooseSubject = subject.id;
      button.innerHTML = `
        <span class="picker-mark" aria-hidden="true"></span>
        <span class="picker-copy"><strong></strong><small></small>
        <span class="picker-recent">Last studied</span></span>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 5 7 7-7 7"/></svg>`;
      const name = subject.name || subject.code || 'Untitled subject';
      const mark = button.querySelector('.picker-mark');
      const code = subject.code?.trim();
      mark.textContent = code && code.length <= 3 ? code : name.split(/\s+/).map(word => word[0]).join('').slice(0, 2).toUpperCase();
      if (/^#[0-9a-f]{6}$/i.test(subject.color)) mark.style.setProperty('--subject-color', subject.color);
      button.querySelector('strong').textContent = name;
      const count = resources.get(subject.id) || 0;
      const details = [code && code !== mark.textContent && code !== name && code, count + (count === 1 ? ' resource' : ' resources')];
      const grades = subject.grades || {};
      const final = averageGrade(grades, grading, true);
      const grade = final ?? averageGrade(grades, grading);
      if (subject.units) details.push(subject.units + (Number(subject.units) === 1 ? ' unit' : ' units'));
      if (grade != null) details.push((final == null ? 'Current ' : 'Final ') + grade.toFixed(2));
      const related = tasks.filter(t => t.subjectId === subject.id);
      if (related.length) {
        const progress = document.createElement('progress');
        progress.max = related.length;
        progress.value = related.filter(t => t.status === 'completed').length;
        progress.setAttribute('aria-label', 'Tasks completed');
        button.querySelector('.picker-copy').append(progress);
        details.push(progress.value + '/' + progress.max + ' tasks');
      }
      if (period.value === 'all') {
        const { semester, schoolYear } = db.getSubjectPeriod(subject);
        details.push(semester, schoolYear);
      }
      button.querySelector('small').textContent = details.filter(Boolean).join(' · ');
      button.querySelector('.picker-recent').hidden = subject.id !== recent;
      button.onclick = () => enter(subject);
      list.append(button);
    }
    root.querySelector('[role=status]').textContent = matches.length ? '' :
      all.length ? 'No subjects this term. Choose All terms or add a subject.' :
      'Add your first subject to keep your resources and notes together.';
  }
  period.onchange = update;
  update();
}
