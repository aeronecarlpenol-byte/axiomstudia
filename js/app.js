import { mountPalette } from './palette.js';
import { formatStudyMinutes } from './studyTime.js';
/**
 * FOCUS//ECE — Application Master Controller
 * Initializes themes, routing, global shortcuts, "I'm Lost" engine, and session logging.
 */

import { db } from './db.js';
import { cloudSync, mountCloudStatus } from './cloudSync.js';
import { renderAdmin } from './views/adminView.js';
import { timer } from './timer.js';
import { Router } from './router.js';
import { JustStartEngine } from './just-start.js';
import { profileComplete } from './studentProfile.js';

import { renderDashboard } from './views/dashboardView.js';
import { renderSubjects } from './views/subjectsView.js';
import { renderGrades } from './views/gradesView.js';
import { renderGradePlanner } from './views/gradePlannerView.js';

import { renderCalendar } from './views/calendarView.js';
import { renderAnalytics } from './views/analyticsView.js';
import { renderSettings } from './views/settingsView.js';
import { renderFocus } from './views/focusView.js';
import { renderTasks } from './views/tasksView.js';
import { renderResources } from './views/resourcesView.js';

class FocusApp {
  constructor() {
    this.starting = true;
    this.refreshProfile();
    db.subscribe(() => this.refreshProfile());
    this.setupRouter();
    this.setupGlobalEvents();
    this.setupLostEngine();
    const banner=document.createElement('div');
    banner.className='workspace-sync-banner';
    document.querySelector('#main-content').before(banner);
    banner.hidden=true;
    mountCloudStatus(banner);
    let hideStatus;
    let hydration = 0;
    cloudSync.subscribe(sync => {
      if(['retry','conflict'].includes(sync.status)){
        clearTimeout(hideStatus);
        banner.hidden=false;
        banner.dataset.warning='true';
      }else if(sync.status==='saved'&&banner.dataset.warning){
        banner.hidden=false;
        delete banner.dataset.warning;
        hideStatus=setTimeout(()=>{banner.hidden=true},2500);
      }else if(sync.status!=='saved')banner.hidden=true;
      if (sync.hydration !== hydration) {
        hydration = sync.hydration;
        this.refreshProfile();
        if (!this.starting && !document.querySelector('input:focus, textarea:focus, [contenteditable]:focus, select:focus, dialog[open]') && this.router.currentRoute !== 'admin') this.router.handleRoute();
      }
    });
    let loadingTimeout;
    // A stalled connection must not keep the durable local workspace locked.
    Promise.race([cloudSync.retry(), new Promise(resolve => { loadingTimeout = setTimeout(resolve, 12000); })]).finally(() => {
      clearTimeout(loadingTimeout);
      this.starting = false;
      this.router.ready = true;
      this.router.init();
    });
  }

  refreshProfile() {
    const profile = db.getUserProfile();
    const theme = profile?.theme || 'dark';
    if (this.theme !== theme) {
      this.theme = theme;
      document.documentElement.dataset.theme = theme;
    }
    const link = document.querySelector('.student-link');
    const name = String(profile?.name || '').trim() || 'Student';
    link.querySelector('span').textContent = name.slice(0, 1).toUpperCase();
    link.querySelector('strong').textContent = name;
    link.querySelector('small').textContent = profile?.section || 'Student profile';
  }

  setupRouter() {
    const content = document.getElementById('main-content');
    const routes = {
      dashboard: renderDashboard,
      subjects: renderSubjects,
      grades: renderGrades,
      'grade-planner': renderGradePlanner,
      calendar: renderCalendar,
      analytics: renderAnalytics,
      settings: renderSettings,
      admin: renderAdmin,
      focus: renderFocus,
      tasks: renderTasks,
      resources: renderResources
    };

    this.router = new Router(routes, content);
    this.router.ready = false;
    document.body.classList.add('setup-required');
    content.innerHTML = `
      <div class="study-space-opening" role="status" aria-live="polite">
        <div class="study-space-opening-wheel" aria-hidden="true">
          <img src="assets/study-space-wheel.png" alt="">
        </div>
        <p class="study-space-opening-text">Opening your study space<span class="study-space-opening-dots" aria-hidden="true"></span></p>
      </div>
    `;
  }

  setupGlobalEvents() {
    this.setupDialogFallback();
    this.setupNavigationToggle();
    mountPalette(this.router);
    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (this.starting || !profileComplete()) return;
      // Escape: close open dialogs
      if (e.key === 'Escape') {
        const openDialog = document.querySelector('dialog[open]');
        if (openDialog) openDialog.close();
      }

      // Spacebar: toggle timer if on focus page and not inside input/textarea
      if (e.code === 'Space' && window.location.hash === '#focus') {
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea' && activeTag !== 'select') {
          e.preventDefault();
          if (timer.state === 'running') timer.pause();
          else timer.start();
        }
      }

      // Ctrl+Shift+A: secret admin shortcut
      if (e.ctrlKey && e.shiftKey && e.key === 'A') {
        e.preventDefault();
        location.hash = '#admin';
      }
    });

    const dialog = document.getElementById('mobile-more-dialog');
    const menu = dialog.querySelector('nav');
    const primary = new Set([...document.querySelectorAll('.mobile-nav a')].map(link => link.hash));
    const openNavigation = (workspace) => {
      document.getElementById('mobile-more-title').textContent = workspace ? 'Navigation' : 'More';
      menu.replaceChildren();
      for (const link of document.querySelectorAll('#desktop-navigation a.nav-item')) {
        if (workspace ? link.hash === '#subjects' : primary.has(link.hash)) continue;
        const item = link.cloneNode(true);
        item.className = '';
        item.dataset.mobileRoute = '';
        menu.append(item);
      }
      dialog.showModal();
    };
    document.getElementById('mobile-nav-more-trigger').onclick = () => openNavigation(false);
    document.addEventListener('click', event => {
      const subject = event.target.closest('a[data-study-subject]');
      if (subject) sessionStorage.setItem('axiom_target_subject_id', decodeURIComponent(subject.dataset.studySubject));
      if (event.target.closest('[data-tool="Navigation"]')) openNavigation(true);
      if (event.target.closest('[data-tool="Search"]')) document.querySelector('.palette-launch').click();
    });
    dialog.onclick = event => {
      if (event.target === dialog || event.target.closest('a, #close-mobile-more')) dialog.close();
    };
  }

  setupNavigationToggle() {
    const storageKey = 'axiom_navigation_hidden';
    const button = document.querySelector('[data-navigation-toggle]');
    const desktop = matchMedia('(min-width: 901px)');
    let compact = false;
    try { compact = localStorage.getItem(storageKey) === '1'; } catch {}
    function apply() {
      const collapsed = desktop.matches && compact;
      document.body.classList.toggle('navigation-hidden', collapsed);
      button.dataset.navigationToggle = collapsed ? 'show' : 'hide';
      button.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-expanded', String(!collapsed));
    }
    apply();
    desktop.addEventListener('change', apply);
    button.onclick = () => {
      compact = !compact;
      apply();
      try { localStorage.setItem(storageKey, compact ? '1' : '0'); } catch {}
    };
  }

  setupDialogFallback() {
    const probe = document.createElement('dialog');
    if (typeof probe.showModal === 'function') return;

    const fallbackShowModal = function () {
      if (this.tagName !== 'DIALOG') return;
      this.setAttribute('open', '');
      this.setAttribute('role', 'dialog');
      this.setAttribute('aria-modal', 'true');
      this.classList.add('modal-fallback');
      this.querySelector('button, input, select, textarea, [href]')?.focus();
    };
    const fallbackClose = function () {
      if (this.tagName !== 'DIALOG') return;
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };

    HTMLElement.prototype.showModal = fallbackShowModal;
    HTMLElement.prototype.close = fallbackClose;
  }

  setupLostEngine() {
    const lostBtn = document.getElementById('topbar-btn-lost');
    if (lostBtn) {
      lostBtn.addEventListener('click', () => this.showLostDialog());
    }
  }

  showLostDialog() {
    const modalHtml = `
      <dialog class="modal" id="lost-dialog" style="max-width: 500px;">
        <div class="modal-header">
          <div>
            <h3 style="color: var(--accent-amber);">I'M LOST</h3>
            <p style="font-size: 0.8rem; color: var(--text-muted);">Select what best matches your current state</p>
          </div>
          <button class="btn btn-ghost btn-sm" id="close-lost-modal">✕</button>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; gap: var(--space-2);">
          <button class="btn btn-secondary" style="justify-content: flex-start; text-align: left; padding: var(--space-3);" data-situation="no_idea">
            🧭 I don't know what to study
          </button>
          <button class="btn btn-secondary" style="justify-content: flex-start; text-align: left; padding: var(--space-3);" data-situation="not_understanding">
            🧩 I don't understand the topic
          </button>
          <button class="btn btn-secondary" style="justify-content: flex-start; text-align: left; padding: var(--space-3);" data-situation="too_many_tasks">
            ⚡ I have too many tasks / feeling overwhelmed
          </button>
          <button class="btn btn-secondary" style="justify-content: flex-start; text-align: left; padding: var(--space-3);" data-situation="procrastinating">
            ⏳ I'm procrastinating / resistance is high
          </button>
          <button class="btn btn-secondary" style="justify-content: flex-start; text-align: left; padding: var(--space-3);" data-situation="exam_coming">
            🚨 Exam is coming
          </button>
          <button class="btn btn-secondary" style="justify-content: flex-start; text-align: left; padding: var(--space-3);" data-situation="twenty_minutes">
            ⏱ I only have 20 minutes
          </button>
        </div>
      </dialog>
    `;

    const existing = document.getElementById('lost-dialog');
    if (existing) existing.remove();

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const dialog = document.getElementById('lost-dialog');
    dialog.showModal();

    dialog.querySelector('#close-lost-modal').addEventListener('click', () => dialog.close());

    dialog.querySelectorAll('[data-situation]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const situation = e.currentTarget.getAttribute('data-situation');
        const recommendation = JustStartEngine.getTriageRecommendation(situation);
        dialog.close();
        this.showTriageOutcomeModal(recommendation);
      });
    });
  }

  showTriageOutcomeModal(rec) {
    const task = rec.task;
    const sub = task ? db.getSubjectById(task.subjectId) : null;

    const modalHtml = `
      <dialog class="modal" id="triage-dialog">
        <div class="modal-header">
          <h3 style="color: var(--accent-primary);">YOUR CLARITY PATH</h3>
          <button class="btn btn-ghost btn-sm" id="close-triage-modal">✕</button>
        </div>
        <div class="modal-body" style="padding: var(--space-6);">
          <div style="font-size: 0.95rem; line-height: 1.6; color: var(--text-secondary); background: var(--bg-surface); padding: var(--space-4); border-radius: var(--radius-md); margin-bottom: var(--space-4); border: 1px solid var(--border-card);">
            ${rec.advice}
          </div>

          ${task ? `
            <div style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted); margin-bottom: var(--space-2);">Recommended Action</div>
            <div style="padding: var(--space-4); background: var(--bg-card); border: 1px solid var(--border-strong); border-radius: var(--radius-md);">
              <div style="font-weight: 600; font-size: 1.05rem; color: var(--text-primary);">${task.title}</div>
              <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 4px;">
                ${sub ? `${sub.code} · ` : ''}⏱ Estimated: ${task.estimatedMinutes || 45} mins
              </div>
            </div>
          ` : ''}
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" id="triage-cancel-btn">Dismiss</button>
          ${task ? `
            <button class="btn btn-primary" id="triage-launch-btn">Start Focus on this Task</button>
          ` : ''}
        </div>
      </dialog>
    `;

    const existing = document.getElementById('triage-dialog');
    if (existing) existing.remove();

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const dialog = document.getElementById('triage-dialog');
    dialog.showModal();

    dialog.querySelector('#close-triage-modal').addEventListener('click', () => dialog.close());
    dialog.querySelector('#triage-cancel-btn').addEventListener('click', () => dialog.close());

    const launchBtn = dialog.querySelector('#triage-launch-btn');
    if (launchBtn && task) {
      launchBtn.addEventListener('click', () => {
        dialog.close();
        JustStartEngine.launchTask(task);
      });
    }
  }

  showSessionCompletionModal(sessionData) {
    const durationMinutes = sessionData.durationSeconds == null ? sessionData.durationMinutes : sessionData.durationSeconds / 60;
    if (!(durationMinutes > 0)) { timer.reset(); return; }
    const session = db.addFocusSession({ ...sessionData, durationMinutes }, { recordOnly: true });
    const sub = sessionData.subjectId ? db.getSubjectById(sessionData.subjectId) : null;
    const top = sessionData.topicId ? db.getTopicById(sessionData.topicId) : null;
    const reactionStickers = [
      ['assets/session-celebration-sticker.png', 'Thumbs-up smiley'],
      ['assets/session-reaction-grade.png', 'Smiley holding an A-plus grade'],
      ['assets/session-reaction-cool.png', 'Cool smiley giving a thumbs-up'],
      ['assets/session-reaction-timeout.jpg', 'Funny timeout reaction'],
      ['assets/session-reaction-cat.jpg', 'Funny cat holding a clock']
    ];
    const [stickerSrc, stickerAlt] = reactionStickers[Math.floor(Math.random() * reactionStickers.length)];

    const modalHtml = `
      <dialog class="modal" id="session-log-dialog">
        <div class="modal-header">
          <div style="display: flex; align-items: center; gap: var(--space-2);">
            <span style="color: var(--accent-emerald); font-size: 1.25rem;">✓</span>
            <h3>SESSION COMPLETE</h3>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="cancel-session-log-btn" aria-label="Close session summary" title="Close">✕</button>
        </div>
        <div class="modal-body">
          <div class="session-complete-card">
            <img class="session-reaction-sticker" src="${stickerSrc}" alt="${stickerAlt}">
            <div class="session-complete-copy">
              <span class="session-complete-eyebrow">Nice work!</span>
              <div class="session-complete-duration">${formatStudyMinutes(durationMinutes)}</div>
              <div class="session-complete-label">Focus Duration</div>
              <div class="session-complete-context">${sub ? sub.code : 'General Study'}${top ? ` · ${top.name}` : ''}</div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-primary" id="save-session-log-btn">Done</button>
        </div>
      </dialog>
    `;

    const existing = document.getElementById('session-log-dialog');
    if (existing) existing.remove();

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const dialog = document.getElementById('session-log-dialog');
    dialog.showModal();
    dialog.addEventListener('close', () => {
      timer.reset();
      dialog.remove();
    });
    dialog.querySelector('#cancel-session-log-btn').addEventListener('click', () => dialog.close());

    dialog.querySelector('#save-session-log-btn').addEventListener('click', () => {
      db.addFocusSession(session);

      dialog.close();
    });
  }

  launchTaskById(taskId) {
    const task = db.getTaskById(taskId);
    if (task) {
      JustStartEngine.launchTask(task);
    }
  }
}

export function showToast(message, duration = 3000) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.innerHTML = `<span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 200ms ease';
    setTimeout(() => toast.remove(), 250);
  }, duration);
}
window.showToast = showToast;

// Expose key singletons globally for cross-view access
window._axiomJustStart = { JustStartEngine };
window._axiomTimer = { timer };
window._axiomSetTimerContext = (subjectId, topicId, taskId) => {
  timer.setContext(subjectId, topicId, taskId);
};

// Global bootstrap
timer.onReset = id => db.finishCheckpoint(id);
timer.onProgress = session => db.addFocusSession(session, { progress: true });
window.addEventListener('pagehide', () => { timer.persist(); timer.recordProgress(); });
document.addEventListener('visibilitychange', () => { timer.persist(); timer.recordProgress(); });
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.focusApp = new FocusApp();
    timer.restore();
  });
} else {
  window.focusApp = new FocusApp();
  timer.restore();
}
