import { icon } from '../icons.js';
import { subjectStudyTimeMarkup } from '../subjectStudyTime.js';
/**
 * Axiom Studia — Academic Analytics & Study Reports
 * Clean SVG charts for daily/weekly focus time, subject breakdown, study streaks, and completion consistency.
 */

import { db } from '../db.js';
import { calculateGWA } from '../grading.js';
import { formatStudyMinutes } from '../studyTime.js';
import { mountFocusHistory } from './focusHistory.js';

const TERMS=['1st Semester','2nd Semester','3rd Semester'];
const LABELS=['1st Term','2nd Term','3rd Term'];
const KEY='axiom_analytics_year_term';
function periodSubjects(year,term){return db.getSubjects().filter(s=>{const p=db.getSubjectPeriod(s);return p.schoolYear===year&&(term==='overall'||p.semester===term)});}

export function renderAnalytics(container) {
  let dispose;
  function redraw() {
    dispose?.();
    dispose = mountAnalytics(container, redraw);
  }
  redraw();
  return () => dispose?.();
}

function mountAnalytics(container, redraw) {
  let stored={};try{stored=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
  const years=[...new Set([...db.getSubjects().map(s=>db.getSubjectPeriod(s).schoolYear),db.getAcademicPeriod().schoolYear].filter(Boolean))].sort((a,b)=>b.localeCompare(a));
  let year=years.includes(stored.year)?stored.year:(db.getAcademicPeriod().schoolYear||years[0]||'');
  let term=TERMS.includes(stored.term)||stored.term==='overall'?stored.term:(db.getAcademicPeriod().semester||'overall');
  const subjects=periodSubjects(year,term), ids=new Set(subjects.map(s=>s.id));
  const sessions=db.getFocusSessions().filter(s=>!s.inProgress&&(!s.subjectId||ids.has(s.subjectId)));
  const preference = 'axiom_study_session_logs_collapsed';
  let collapsed = true;
  try { collapsed = localStorage.getItem(preference) !== '0'; } catch { /* Default to collapsed. */ }
  let logRows = studyLogRows(sessions);
  const tasks = db.getTasks().filter(t=>ids.has(t.subjectId));
  const gwa=calculateGWA(subjects,db.getGradingSystem(),'final');

  const grades=['prelim','midterm','endterm'].map(key=>calculateGWA(subjects,db.getGradingSystem(),key).value);
  const totalFocusMinutes = sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
  const avgSessionLength = sessions.length ? Math.round(totalFocusMinutes / sessions.length) : 0;

  // Streak & consistency
  const studyDates = new Set(sessions.map(s => s.startTime ? db.getTodayDate(new Date(s.startTime)) : null).filter(Boolean));
  const streak = studyDates.size; // Active study days

  const completedCount = tasks.filter(t => t.status === 'completed').length;
  container.innerHTML = `
    <div class="tasks-toolbar">
      <div>
        <h2>Analytics</h2>
      </div>
      <label class="analytics-year-picker">Academic year <select id="analytics-year">${!years.length ? '<option value="">All years</option>' : ''}${years.map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')}</select></label>
    </div>
    <nav class="analytics-term-tabs">${[...TERMS,'overall'].map((t,i)=>`<button class="btn ${term===t?'btn-primary':'btn-secondary'}" data-term="${t}">${t==='overall'?'All terms':LABELS[i]}</button>`).join('')}</nav>
    <div class="analytics-year-caption">${year || 'All years'} · ${term==='overall'?'All terms':LABELS[TERMS.indexOf(term)]}</div>

    <!-- Top Key Metrics Cards -->
    <div class="analytics-summary" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--space-4); margin-bottom: var(--space-6);">
      <div class="card analytics-metric"><span>${term==='overall'?'Overall GWA':'Term GWA'}</span><strong>${gwa.value==null?'N/A':gwa.value.toFixed(2)}</strong></div>
      <div class="card" style="text-align: center;">
        <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase;">Total Focus Time</div>
        <div style="font-size: 1.8rem; font-weight: 700; font-family: var(--font-mono); color: var(--accent-primary); margin-top: 4px;">
          ${formatStudyMinutes(totalFocusMinutes)}
        </div>
      </div>

      <div class="card" style="text-align: center;">
        <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase;">Tasks completed</div>
        <div style="font-size: 1.8rem; font-weight: 700; font-family: var(--font-mono); color: var(--accent-indigo); margin-top: 4px;">
          ${completedCount} / ${tasks.length}
        </div>
      </div>

      <div class="card" style="text-align: center;">
        <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase;">Avg Session Length</div>
        <div style="font-size: 1.8rem; font-weight: 700; font-family: var(--font-mono); color: var(--accent-emerald); margin-top: 4px;">
          ${avgSessionLength}m
        </div>
      </div>

      <div class="card" style="text-align: center;">
        <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase;">Study days</div>
        <div style="font-size: 1.8rem; font-weight: 700; font-family: var(--font-mono); color: var(--accent-amber); margin-top: 4px;">
          ${streak} days
        </div>
      </div>
    </div>

    <!-- Charts Row -->
    <details class="term-trend" ${grades.filter(v=>v!=null).length>1?'':'hidden'}><summary>GWA by grading period</summary>
      ${grades.map((v,i)=>['Prelim','Midterm','Endterm'][i]+' '+(v==null?'—':v.toFixed(2))).join(' · ')}
    </details>
    <div class="analytics-charts">
      <div class="card focus-history">
        <div class="card-header">
          <div class="card-title">Weekly study time</div>
          <button type="button" class="btn btn-ghost btn-sm" data-focus-action="calendar" aria-label="Choose a focus history date" aria-expanded="false" aria-controls="focus-history-calendar">${icon('calendar')}</button>
        </div>
        <div class="focus-history-modes" role="group" aria-label="Focus distribution view">
          <button type="button" class="btn btn-secondary btn-sm" data-focus-action="weekly">7-Day View</button>
          <button type="button" class="btn btn-secondary btn-sm" data-focus-action="daily">Daily View</button>
        </div>
        <div id="focus-history-calendar" class="focus-history-calendar" hidden></div>
        <div class="focus-history-chart" aria-live="polite"></div>
        <button type="button" class="btn btn-ghost btn-sm" data-focus-action="weekly" data-focus-back hidden>Back to Current 7 Days</button>
      </div>

      <div data-subject-study-time>${subjectStudyTimeMarkup(subjects, sessions, 'analytics-study-time-title')}</div>
    </div>

    <section class="card study-logs" aria-labelledby="study-logs-toggle">
      <h3 class="study-logs-heading">
        <button type="button" id="study-logs-toggle" aria-expanded="${!collapsed}" aria-controls="study-logs-content">
          <span class="card-title">${icon('timer')} Study Session Logs</span>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path d="m4 6 4 4 4-4"/>
          </svg>
        </button>
      </h3>
      <div class="study-logs-body" id="study-logs-content" aria-hidden="${collapsed}" ${collapsed ? 'inert' : ''}>
        <div class="study-logs-inner">
          <div class="card-subtitle" data-study-log-count>${sessions.length} completed sessions</div>
          <div class="study-logs-table">
            <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem; text-align: left;">
              <thead>
                <tr style="border-bottom: 1px solid var(--border-card); color: var(--text-muted); font-size: 0.78rem; text-transform: uppercase;">
                  <th style="padding: var(--space-2) var(--space-3);">Subject & Topic</th>
                  <th style="padding: var(--space-2) var(--space-3);">Duration</th>
                  <th style="padding: var(--space-2) var(--space-3);">Goal Outcome</th>
                  <th style="padding: var(--space-2) var(--space-3);">Difficulty / Confidence</th>
                  <th style="padding: var(--space-2) var(--space-3);">Key Takeaways</th>
                </tr>
              </thead>
              <tbody>
                ${logRows}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  `;
  let stopHistory = mountFocusHistory(container.querySelector('.focus-history'));
  let stopLogs = null;
  const saveChoice=()=>{try{localStorage.setItem(KEY,JSON.stringify({year,term}))}catch{}};
  container.querySelector('#analytics-year')?.addEventListener('change',e=>{year=e.target.value;saveChoice();redraw()});
  container.querySelectorAll('[data-term]').forEach(b=>b.addEventListener('click',()=>{term=b.dataset.term;saveChoice();redraw()}));
  const toggle = container.querySelector('#study-logs-toggle');
  const body = container.querySelector('#study-logs-content');
  const count = body.querySelector('[data-study-log-count]');
  const tableBody = body.querySelector('tbody');
  toggle.addEventListener('click', () => {
    collapsed = !collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    body.inert = collapsed;
    body.setAttribute('aria-hidden', String(collapsed));
    try { localStorage.setItem(preference, collapsed ? '1' : '0'); } catch { /* The toggle still works. */ }
  });
  let lastChart = subjectStudyTimeMarkup(subjects, sessions, 'analytics-study-time-title');
  stopLogs = db.subscribe(() => {
    const currentSessions = db.getFocusSessions().filter(s=>!s.inProgress&&(!s.subjectId||ids.has(s.subjectId)));
    const chart = container.querySelector('[data-subject-study-time]');
    const markup = subjectStudyTimeMarkup(subjects, currentSessions, 'analytics-study-time-title');
    if (lastChart !== markup) {
      chart.innerHTML = markup;
      lastChart = markup;
    }
    const updated = studyLogRows(currentSessions);
    if (updated === logRows) return;
    logRows = updated;
    count.textContent = currentSessions.length + ' completed sessions';
    tableBody.innerHTML = logRows;
  });
  return () => { stopHistory(); stopLogs(); };
}

function studyLogRows(sessions) {
  return sessions.map(sess => {
    const sub = db.getSubjectById(sess.subjectId);
    const top = db.getTopicById(sess.topicId);
    return `
      <tr style="border-bottom: 1px solid var(--border-subtle);">
        <td style="padding: var(--space-3);">
          <div style="font-weight: 600;">${sub ? sub.code : 'Study'}</div>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${top ? top.name : 'General focus'}</div>
        </td>
        <td style="padding: var(--space-3); font-family: var(--font-mono); font-weight: 600; color: var(--accent-primary);">
          ${formatStudyMinutes(sess.durationMinutes)}
        </td>
        <td style="padding: var(--space-3);">
          <span class="badge ${sess.completedGoal === 'finished' ? 'badge-emerald' : sess.completedGoal ? 'badge-amber' : 'badge-cyan'}">
            ${sess.completedGoal || 'Session logged'}
          </span>
        </td>
        <td style="padding: var(--space-3); font-family: var(--font-mono); font-size: 0.8rem;">
          ${sess.difficulty != null ? `Diff: ${sess.difficulty}/5` : ''}${sess.difficulty != null && sess.confidence != null ? ' · ' : ''}${sess.confidence != null ? `Conf: ${sess.confidence}/5` : ''}${sess.difficulty == null && sess.confidence == null ? '—' : ''}
        </td>
        <td style="padding: var(--space-3); color: var(--text-secondary); max-width: 280px;">
          ${sess.whatLearned ? `<div><b>Learned:</b> ${sess.whatLearned}</div>` : ''}
          ${sess.whatToReview ? `<div style="color: var(--accent-amber); font-size: 0.78rem; margin-top: 2px;"><b>Review:</b> ${sess.whatToReview}</div>` : ''}
        </td>
      </tr>
    `;
  }).join('');
}
