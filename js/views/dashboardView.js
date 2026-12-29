import { icon } from '../icons.js';
import { recommendations } from '../recommend.js';
import { subjectStudyTimeMarkup } from '../subjectStudyTime.js';
import { mountFocusHistory } from './focusHistory.js';
import { calculateGWA } from '../grading.js';
import { blueprint } from './blueprint.js';
import { db } from '../db.js';
import { taskScheduledDate } from '../taskSchedule.js';
import { agendaIsDone, CALENDAR_TYPES } from '../calendarClassification.js';
import { formatStudyMinutes } from '../studyTime.js';
import { timer } from '../timer.js';
import { showCreateTaskModal, showEditTaskModal } from './tasksView.js';

const escapeText=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
export function renderDashboard(container) {
  let dbUnsubscribe = null;
  let clockInterval = null;
  let stopHistory = null;
  let renderedContent = '';

  function recentSessions(focusSessions, subjects) {
    const activity = focusSessions.filter(session => Number.isFinite(Date.parse(session.startTime)))
      .sort((a,b) => Date.parse(b.startTime) - Date.parse(a.startTime)).slice(0,3);

    return activity.map(session => `
        <div>
          <span>${escapeText(subjects.find(s => s.id === session.subjectId)?.name || 'Focus session')}</span>
          <time>${new Date(session.startTime).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time>
          <strong>${formatStudyMinutes(session.durationMinutes || 0)}</strong>
        </div>`).join('') || '<p>Finish a focus session to see it here.</p>';
  }

  function contentSnapshot() {
    return JSON.stringify([db.getUserProfile(), db.getSubjects(), db.getTasks(), db.getExams()]);
  }

  function render() {
    stopHistory?.();
    renderedContent = contentSnapshot();
    const profile = db.getUserProfile() || {};
    const displayName = String(profile.name || profile.preferredName || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
    const subjects = db.getSubjectsForPeriod() || [];
    const allTasks = db.getTasks() || [];
    const focusSessions = db.getFocusSessions() || [];
    const todayStr = db.getTodayDate();

    // ── Greeting Calculation ──
    const hour = new Date().getHours();
    let greeting = 'Good morning';
    if (hour >= 12 && hour < 17) greeting = 'Good afternoon';
    else if (hour >= 17) greeting = 'Good evening';

    // ── Metrics Calculation ──
    const completedToday = allTasks.filter(t => t.status === 'completed' && t.completedAt && db.isSameLocalDate(t.completedAt, todayStr)).length;
    const activeTasks = allTasks.filter(task => task.status !== 'completed');
    const todayTasks = activeTasks.filter(task => taskScheduledDate(task) === todayStr ||
      task.deadline === todayStr || db.isSameLocalDate(task.deadline, todayStr));
    const remainingToday = activeTasks.filter(t=>db.getTaskDeadlineStatus(t)==="due_today").length;

    const todaySessions = focusSessions.filter(fs => fs.startTime && db.isSameLocalDate(fs.startTime, todayStr));
    const todayMins = todaySessions.reduce((acc, fs) => acc + (fs.durationMinutes || 0), 0);

    // ── Today's Priorities Sorting & Filtering ──
    const priorityWeights = { urgent: 0, high: 1, medium: 2, low: 3 };

    const planned=new Set(todayTasks);
    const priorityTasks = activeTasks.filter(t=>planned.has(t)||db.getTaskDeadlineStatus(t)==='overdue').map(t => {
      const deadlineStatus = db.getTaskDeadlineStatus(t);
      const subject = subjects.find(s => s.id === t.subjectId);
      return {
        ...t,
        deadlineStatus,
        scheduledToday: taskScheduledDate(t) === todayStr,
        subject,
        priorityRank: priorityWeights[t.priority] ?? 2
      };
    });

    priorityTasks.sort((a, b) => {
      // 1. Overdue first
      if (a.deadlineStatus === 'overdue' && b.deadlineStatus !== 'overdue') return -1;
      if (b.deadlineStatus === 'overdue' && a.deadlineStatus !== 'overdue') return 1;

      // 2. Due today second
      if (a.deadlineStatus === 'due_today' && b.deadlineStatus !== 'due_today') return -1;
      if (b.deadlineStatus === 'due_today' && a.deadlineStatus !== 'due_today') return 1;

      if (a.scheduledToday && !b.scheduledToday) return -1;
      if (b.scheduledToday && !a.scheduledToday) return 1;

      // 3. Priority weight
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;

      // 4. Earliest deadline
      if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline);
      if (a.deadline) return -1;
      if (b.deadline) return 1;
      return 0;
    });

    // ── Deadline Awareness Section ──
    // Tasks and exams with approaching deadlines
    const upcomingDeadlines = [];

    for (const t of activeTasks) {
      const plannedDate = taskScheduledDate(t);
      const deadline = t.deadline || (plannedDate >= todayStr ? plannedDate : null);
      if (!deadline) continue;
      const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(deadline);
      const timestamp = new Date(isDateOnly ? deadline + 'T00:00:00' : deadline).getTime();
      if (!Number.isFinite(timestamp)) continue;
      const status = t.deadline ? db.getTaskDeadlineStatus(t) : 'scheduled';
      const subject = subjects.find(s => s.id === t.subjectId);
      upcomingDeadlines.push({
        id: t.id,
        title: t.title,
        type: 'task',
        taskType: t.taskType || 'assignment',
        subjectCode: subject?.code || 'ACAD',
        deadline,
        status,
        timestamp
      });
    }

    // Add upcoming exams
    const exams = (db.getExams() || []).filter(exam=>!agendaIsDone(exam));
    exams.forEach(ex => {
      if (ex.date) {
        const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(ex.date) ? ex.date + 'T00:00:00' : ex.date);
        if (!Number.isFinite(d.getTime())) return;
        const subject = subjects.find(s => s.id === ex.subjectId);
        if (db.getTodayDate(d) < todayStr) return;
        const examDay = db.getTodayDate(d);
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        let status = 'upcoming';
        if (examDay === todayStr) status = 'today';
        else if (examDay === db.getTodayDate(tomorrow)) status = 'tomorrow';

        const eventType = ex.eventType || 'exam';
        upcomingDeadlines.push({
          id: ex.id,
          title: ex.title || 'Event',
          type: 'exam',
          taskType: eventType,
          eventType,
          subjectCode: subject?.code || (CALENDAR_TYPES[eventType] || 'Exam').toUpperCase(),
          deadline: ex.date,
          status,
          timestamp: d.getTime()
        });
      }
    });

    upcomingDeadlines.sort((a, b) => a.timestamp - b.timestamp);
    const urgentCount = upcomingDeadlines.filter(d => d.status === 'overdue' || d.status === 'due_today' || d.status === 'today').length;

    const period = db.getAcademicPeriod();
    const gwa = calculateGWA(subjects, db.getGradingSystem(), 'final');
    container.innerHTML = `
      <div class="dash-command-center">

        <header class="study-header">
          <div>
            <div class="term-label">${escapeText([period.semester,period.schoolYear].filter(Boolean).join(' / ') || 'Academic overview')}</div>
            <h1 class="jjk-eyebrow">${greeting}${displayName ? ", "+displayName : ""}</h1>
          </div>
          <a href="#focus" class="btn btn-secondary">
            ${icon('timer')}
            Focus timer
          </a>
        </header>
        <section class="study-plan" aria-labelledby="suggest-title">
          <div class="study-copy">
            <div class="figure-label">01 &nbsp; / &nbsp; Up next</div>
            <h2 id="suggest-title">Workspace</h2>
            <p id="suggest-reason"></p>
            <div class="suggest-actions">
              <a id="suggest-start" class="btn btn-primary" href="#subjects">Start studying</a>
              <button id="suggest-next" class="btn btn-ghost btn-sm">Next</button>
            </div>
          </div>
          ${blueprint}
        </section>

        <!-- ── 2. SUMMARY METRIC STRIP ─────────────────────────────────── -->
        <section class="dash-stats-bar" aria-label="Daily Study Summary">
          <a href="#grades" class="dash-stat-box">
            <div class="dash-stat-label">${gwa.partial ? 'Partial' : 'Final'} GWA</div>
            <div class="dash-stat-val">${gwa.value?.toFixed(2) ?? '—'}</div>
            <div class="dash-stat-sub">View grades</div>
          </a>
          <div class="dash-stat-box" title="Completed tasks today">
            <div class="dash-stat-label">Done today</div>
            <div class="dash-stat-val">${completedToday}</div>
            <div class="dash-stat-sub">tasks finished</div>
          </div>

          <div class="dash-stat-box" title="Pending tasks due today">
            <div class="dash-stat-label">DUE TODAY</div>
            <div class="dash-stat-val">${remainingToday}</div>
            <div class="dash-stat-sub">tasks remaining</div>
          </div>


          <div class="dash-stat-box" title="Study time today">
            <div class="dash-stat-label">Focus today</div>
            <div class="dash-stat-val" data-today-study-time>${formatStudyMinutes(todayMins)}</div>
            <div class="dash-stat-sub">tracked focus time</div>
          </div>
        </section>

        <!-- ── 3. MAIN COMMAND TWO-COLUMN GRID ─────────────────────────── -->
        <div class="dash-tactical-grid">
          <section class="card dash-panel-priorities" aria-label="Today's Priorities">
            <div class="card-header">
              <div>
                <div class="card-title" style="display: flex; align-items: center; gap: 8px;">
                  Today's Priorities
                </div>
              </div>
              <div class="dash-panel-actions">
                <button class="btn btn-ghost btn-sm" id="btn-dash-add-task">+ Add task</button>
                <a href="#tasks" class="btn btn-secondary btn-sm">All Tasks →</a>
              </div>
            </div>

            ${priorityTasks.length === 0 ? `
              <div class="dash-priorities-empty">
                <div class="dash-empty-title">All caught up for today!</div>
                <p class="dash-empty-sub">No unfinished tasks are scheduled or due today.</p>
              </div>
            ` : `
              <div class="dash-priority-list">
                ${priorityTasks.slice(0,5).map(task => {
                  const dlStatus = task.deadlineStatus;
                  const isOverdue = dlStatus === 'overdue';
                  const isDueToday = dlStatus === 'due_today';
                  const isDueTomorrow = dlStatus === 'due_tomorrow';

                  let statusChip = '';
                  if (isOverdue) statusChip = '<span class="task-status-chip chip-overdue">OVERDUE</span>';
                  else if (isDueToday) statusChip = '<span class="task-status-chip chip-due-today">DUE TODAY</span>';
                  else if (task.scheduledToday) statusChip = '<span class="task-status-chip chip-due-today">PLANNED TODAY</span>';
                  else if (isDueTomorrow) statusChip = '<span class="task-status-chip chip-due-tomorrow">TOMORROW</span>';
                  else statusChip = '<span class="task-status-chip chip-upcoming">SCHEDULED</span>';

                  return `
                    <div class="dash-priority-item ${isOverdue ? 'priority-overdue' : ''} ${isDueToday ? 'priority-today' : ''}" data-task-id="${task.id}">
                      <button class="dash-task-check-btn" data-action="dash-toggle-task" data-task-id="${task.id}" title="Mark completed" aria-label="Mark completed">
                        <span class="dash-check-mark">✓</span>
                      </button>

                      <div class="dash-task-main">
                        <div class="dash-task-title-row">
                          <span class="dash-task-title" title="${escapeText(task.title)}">${escapeText(task.title)}</span>
                        </div>
                        <div class="dash-task-meta-row">
                          ${task.subject ? `
                            <span class="badge subject-badge">
                              ${escapeText(task.subject.code)}
                            </span>
                          ` : ''}
                          ${statusChip}
                          <span class="badge badge-secondary" style="font-size: 0.62rem; padding: 1px 5px;">
                            ${(task.priority || 'medium').toUpperCase()}
                          </span>
                          ${task.deadline ? `
                            <span class="dash-task-deadline-time">
                              ${new Date(task.deadline.includes("T")?task.deadline:task.deadline+"T00:00:00").toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                              ${task.deadline.includes('T') ? new Date(task.deadline).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          ` : ''}
                        </div>
                      </div>

                      <div class="dash-task-actions">
                        <button class="btn btn-secondary btn-sm dash-btn-task-action" data-action="dash-study-task" data-task-id="${task.id}" data-subject-id="${task.subjectId || ''}" title="Study this task in workspace">
                          Study
                        </button>
                        <button class="btn btn-ghost btn-sm dash-btn-task-action" data-action="dash-edit-task" data-task-id="${task.id}" title="Edit task details">
                          Edit
                        </button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </section>

          <section class="card dash-panel-deadlines" aria-label="Upcoming Deadlines">
            <div class="card-header">
              <div>
                <div class="card-title">Deadlines ${urgentCount ? `· ${urgentCount} urgent` : ""}</div>
              </div>
              <a href="#calendar" class="btn btn-secondary btn-sm">Calendar →</a>
            </div>

            ${upcomingDeadlines.length === 0 ? `
              <div class="dash-deadlines-empty">
                <span>No upcoming tasks or exams.</span>
              </div>
            ` : `
              <div class="dash-deadline-list">
                ${upcomingDeadlines.slice(0,5).map(item => {
                  const isUrgent = item.status === 'overdue' || item.status === 'due_today' || item.status === 'today';
                  let label = item.status === 'scheduled' ? 'Scheduled' : 'Upcoming';
                  if (item.status === 'overdue') label = 'OVERDUE';
                  else if (item.status === 'due_today') label = 'DUE TODAY';
                  else if (item.status === 'today') label = 'TODAY';
                  else if (item.status === 'due_tomorrow' || item.status === 'tomorrow') label = 'TOMORROW';

                  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(item.deadline) ? item.deadline + 'T00:00:00' : item.deadline);
                  const formattedDate = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                  const formattedTime = item.deadline.includes('T') ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';

                  return `
                    <div class="dash-deadline-item ${isUrgent ? 'deadline-urgent' : ''}">
                      <div class="dash-deadline-badge-col">
                        <span class="badge subject-badge">
                          ${escapeText(item.subjectCode)}
                        </span>
                      </div>
                      <div class="dash-deadline-content">
                        <a class="dash-deadline-title" href="#calendar?date=${encodeURIComponent(item.deadline.slice(0, 10))}" title="View in Calendar">${escapeText(item.title)}</a>
                        <div class="dash-deadline-sub">
                          <span class="dash-deadline-tag ${item.status}">${label}</span>
                          <span class="dash-deadline-when">${formattedDate} ${formattedTime ? `· ${formattedTime}` : ''}</span>
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </section>
        </div>

    <div class="analytics-charts">
      <div class="card focus-history">
        <div class="card-header">
          <div class="card-title">7-Day Focus Distribution</div>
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

      <div data-subject-study-time>${subjectStudyTimeMarkup(subjects, focusSessions.filter(session => !session.subjectId || subjects.some(subject => subject.id === session.subjectId)), 'dash-progress-title')}</div>
    </div>
    <section class="recent-study">
      <h2>Recent sessions</h2>
      <div class="session-list">${recentSessions(focusSessions, subjects)}</div>
    </section>
      </div>
    `;

    const picks=recommendations(subjects,activeTasks,exams,focusSessions,db.getGradingSystem(),todayStr);
    const recent = db.getContinueStudyingDestination();
    if (recent?.subject && ['recorded', 'session'].includes(recent.source)) {
      const resource = recent.resource;
      const seconds = Math.floor(recent.playbackPosition || 0);
      const position = resource?.type === 'pdf' ? 'Page ' + recent.page :
        seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : '';
      picks.unshift({
        ...recent, resume: true,
        reason: [resource?.title || recent.task?.title || 'Last study session', position].filter(Boolean).join(' · '),
      });
    }
    const limit = recent?.subject ? 4 : 3;
    picks.splice(limit);
    let index=0;
    const next=container.querySelector('#suggest-next');
    next.hidden=!picks.length;
    if(picks.length===1)next.textContent='Dismiss';
    function suggest(){
      const pick=picks[index];
      if(!pick)return;
      container.querySelector('#suggest-title').textContent=pick.subject.name||pick.subject.code;
      container.querySelector('#suggest-reason').textContent=pick.reason;
      const start = container.querySelector('#suggest-start');
      start.textContent = pick.resume ? 'Continue studying' : 'Start studying';
      start.onclick=()=>{
        if (pick.resource) sessionStorage.setItem('axiom_target_resource_id',pick.resource.id);
        sessionStorage.setItem('axiom_target_subject_id',pick.subject.id);
        if(pick.task)sessionStorage.setItem('axiom_target_task_id',pick.task.id);
      };
    }
    next.onclick=()=>{
      if(picks.length===1){
        next.hidden=true;
        container.querySelector('#suggest-title').textContent='Workspace';
        container.querySelector('#suggest-reason').textContent='';
        container.querySelector('#suggest-start').textContent='Start studying';
        container.querySelector('#suggest-start').onclick=null;
      }else {index=(index+1)%picks.length;suggest()}
    };
    suggest();
    stopHistory = mountFocusHistory(container.querySelector('.focus-history'));

    // ── EVENT LISTENERS ─────────────────────────────────────────────

    // Add Task Buttons
    const openAddTask = () => showCreateTaskModal(render);
    container.querySelector('#btn-dash-add-task')?.addEventListener('click', openAddTask);

    // Task Checkbox: Complete Task from Dashboard
    container.querySelectorAll('[data-action="dash-toggle-task"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const taskId = e.currentTarget.getAttribute('data-task-id');
        const task = db.getTaskById(taskId);
        if (task) {
          const next = task.status === 'completed' ? 'not_started' : 'completed';
          db.updateTask(taskId, {
            status: next,
            completedAt: next === 'completed' ? new Date().toISOString() : null
          });
          window.showToast?.(next === 'completed' ? '✓ Task completed!' : 'Task reopened.');
          // Auto-sync across views handled via db.subscribe, but render() triggers immediate UI update
          render();
        }
      });
    });

    // Study Task: Jump to Subject Workspace with task loaded in timer
    container.querySelectorAll('[data-action="dash-study-task"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const taskId = e.currentTarget.getAttribute('data-task-id');
        const subId = e.currentTarget.getAttribute('data-subject-id');
        if (subId) {
          sessionStorage.setItem('axiom_target_subject_id', subId);
          sessionStorage.setItem('axiom_target_task_id',taskId);
          window.location.hash = '#subjects';
        }
      });
    });

    // Edit Task
    container.querySelectorAll('[data-action="dash-edit-task"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const taskId = e.currentTarget.getAttribute('data-task-id');
        const task = db.getTaskById(taskId);
        if (task) {
          showEditTaskModal(task, render);
        }
      });
    });

  }

  // Initial render
  render();

  // Reactive synchronization: listen to db updates so dashboard immediately updates
  dbUnsubscribe = db.subscribe(() => {
    if (container.isConnected) {
      if (contentSnapshot() !== renderedContent) {
        render();
        return;
      }
      // Timer checkpoints should not replace the dashboard, replay its entrance,
      // or discard the selected chart date and keyboard focus.
      const sessions = db.getFocusSessions() || [];
      const today = db.getTodayDate();
      const minutes = sessions.filter(session => session.startTime && db.isSameLocalDate(session.startTime, today))
        .reduce((total, session) => total + (session.durationMinutes || 0), 0);
      const total = container.querySelector('[data-today-study-time]');
      if (total) total.textContent = formatStudyMinutes(minutes);
      const subjects = container.querySelector('[data-subject-study-time]');
      if (subjects) {
        const periodSubjects = db.getSubjectsForPeriod() || [];
        container.querySelector('.session-list').innerHTML = recentSessions(sessions, periodSubjects);
        const ids = new Set(periodSubjects.map(subject => subject.id));
        subjects.innerHTML = subjectStudyTimeMarkup(periodSubjects, sessions.filter(session => !session.subjectId || ids.has(session.subjectId)), 'dash-progress-title');
      }
    }
  });

  // Real-time live clock ticker (lightweight, runs every second)
  let lastCheckedDay = new Date().getDate();
  clockInterval = setInterval(() => {
    if (!container.isConnected) {
      clearInterval(clockInterval);
      return;
    }
    const cur = new Date();

    if (cur.getDate() !== lastCheckedDay) {
      lastCheckedDay = cur.getDate();
      render();
    }
  }, 30000);

  // Router unmount cleanup
  return () => {
    stopHistory?.();
    if (dbUnsubscribe) {
      dbUnsubscribe();
      dbUnsubscribe = null;
    }
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  };
}
