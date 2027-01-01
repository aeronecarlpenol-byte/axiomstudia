/**
 * Axiom Studia — Settings & System Configuration
 * Academic profile and preferences.
 */

import { contactArtwork } from './contactArtwork.js';
import { db } from '../db.js';
import { leaveWorkspace } from '../leaveWorkspace.js';
import { listBackups, backupStore } from '../syncReview.js';
import { clearStoredPdfs } from '../pdfStorage.js';
import { studentFields, validateStudentDetails, saveStudentDetails } from '../studentProfile.js';

const escapeSetting = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":"&#39;" })[char]);

const symbols = {
  profile: 'M2 8l10-5 10 5-10 5zM6 10v6q6 5 12 0v-6M22 8v8',
  account: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  data: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0'
};
function settingIcon(key) {
  return `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${symbols[key]}"/></svg>`;
}

export function renderSettings(container) {
  function render() {
    const profile = db.getUserProfile() || {};
    const period = db.getAcademicPeriod();

    container.innerHTML = `
      <div class="preferences">
        <header class="preferences-banner">
          <small>AXIOM STUDIA &nbsp; / &nbsp; WORKSPACE</small>
          <div class="tasks-toolbar"><h2>Settings</h2></div>
        </header>
        <div class="preferences-grid">
        <section class="pref-card profile-card">
          <h3 class="card-title">${settingIcon('profile')}Student profile</h3>
          <form id="profile-form">
            ${studentFields.map(({ key, label, placeholder, autocomplete }) => `
              <div class="form-group">
                <label class="form-label" for="profile-${key}">${label}</label>
                <input id="profile-${key}" name="${key}" type="text" required maxlength="200" value="${escapeSetting(profile[key])}" placeholder="${placeholder}" autocomplete="${autocomplete || 'off'}" aria-describedby="profile-${key}-error">
                <span class="profile-field-error" id="profile-${key}-error" data-error="${key}"></span>
              </div>`).join('')}

            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="profile-school">University / School</label>
                <input type="text" id="profile-school" name="school" value="${escapeSetting(profile.school)}" />
              </div>
            </div>

            <fieldset class="academic-settings">
              <legend class="form-label">Current Academic Semester &amp; Year</legend>
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label" for="academic-semester">Semester</label>
                  <select id="academic-semester" name="semester" required>
                    <option value="" disabled ${!['1st Semester','2nd Semester','3rd Semester'].includes(period.semester) ? 'selected' : ''}>Select semester</option>
                    ${['1st Semester','2nd Semester','3rd Semester'].map(value => `<option value="${value}" ${period.semester === value ? 'selected' : ''}>${value}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="academic-school-year">School Year</label>
                  <input id="academic-school-year" type="text" name="schoolYear" value="${escapeSetting(period.schoolYear)}" placeholder="2026–2027" pattern="[0-9]{4}\\s*(?:–|—|-)\\s*[0-9]{4}" title="Enter a school year such as 2026–2027" required />
                </div>
              </div>
            </fieldset>

            <button type="submit" class="btn btn-primary">
              Save Profile Changes
            </button>
            <p class="profile-save-status" role="status" aria-live="polite"></p>
          </form>
        </section>
        <div class="pref-side">
        <section class="pref-card">
          <h3 class="card-title">${settingIcon('account')}Account</h3>
          <p id="account-label"></p>
          <button type="button" class="btn btn-secondary" id="leave-workspace"></button>
          <p role="status" id="account-status"></p>
        </section>
        <section class="pref-card" aria-labelledby="workspace-data-title">
          <h3 class="card-title" id="workspace-data-title">${settingIcon('data')}Workspace Data</h3>
          <div id="sync-backups"></div>
          <p>Clearing this browser removes the workspace, local sync backups and uploaded PDFs. The anonymous online backup remains stored and will no longer be accessible from the new workspace.</p>
          <button type="button" class="btn btn-secondary" id="workspace-clear-data">Clear Workspace Data</button>
          <p id="workspace-clear-status" role="status"></p>
        </section>
        </div>
        </div>
        <section class="pref-card pref-contact" aria-labelledby="feedback-title">
          <div class="contact-body">
          <h3 class="card-title" id="feedback-title">Feedback</h3>
          <div class="pref-links">
            <a class="btn btn-secondary" href="mailto:aeronecarlpenol@gmail.com?subject=Axiom%20Studia%20Feedback">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2"/>
                <path d="m4 7 8 6 8-6"/>
              </svg>
              Send Feedback
            </a>
            <a class="btn btn-secondary" href="https://www.facebook.com/aerone.carl1/" target="_blank" rel="noopener noreferrer"><img src="assets/contact/facebook.svg" alt="" width="16" height="16">Facebook</a>
            <a class="btn btn-secondary" href="https://www.instagram.com/aerone_carl/" target="_blank" rel="noopener noreferrer"><img src="assets/contact/instagram.svg" alt="" width="16" height="16">Instagram</a>
          </div>
          </div>
          ${contactArtwork}
        </section>
      </div>
    `;

    const account = globalThis.axiomAccount;
    container.querySelector('#account-label').textContent = account ? account.email : 'Guest workspace on this browser';
    const leave = container.querySelector('#leave-workspace');
    leave.textContent = account ? 'Sign out' : 'Sign in or create account';
    leave.onclick = () => leaveWorkspace(leave, container.querySelector('#account-status'));
    listBackups(container.querySelector('#sync-backups'), db.cloudState?.uid);
    const clearButton = container.querySelector('#workspace-clear-data');
    if (account) {
      clearButton.previousElementSibling.textContent = 'Signing out keeps your workspace and local PDF files on this device. Use a trusted browser.';
      clearButton.remove();
    }
    const clearStatus = container.querySelector('#workspace-clear-status');
    clearButton.addEventListener('click', async () => {
      if (!window.confirm('Permanently clear the local workspace and uploaded PDFs from this browser and start over?')) return;
      clearButton.disabled = true;
      clearStatus.textContent = 'Clearing workspace data…';
      try {
        if (window.indexedDB) await backupStore('clear');
        await clearStoredPdfs();
        for (const storage of [sessionStorage, localStorage]) {
          const appKeys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
            .filter(key => /^axiom[_-]/.test(key));
          for (const key of appKeys) storage.removeItem(key);
        }
        location.reload();
      } catch {
        clearStatus.textContent = 'Could not finish clearing workspace data. Try again.';
        clearButton.disabled = false;
      }
    });

    // Profile form
    const form = container.querySelector('#profile-form');
    form.addEventListener('input', e => {
      e.target.setCustomValidity?.('');
      e.target.removeAttribute('aria-invalid');
      const error = form.querySelector(`[data-error="${e.target.name}"]`);
      if (error) error.textContent = '';
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const details = validateStudentDetails(form);
      if (!details) return;
      const fd = new FormData(e.target);
      const button = form.querySelector('button[type="submit"]');
      const status = form.querySelector('[role="status"]');
      button.disabled = true;
      status.textContent = 'Saving…';
      try {
        await saveStudentDetails(details, { updates: {
          school: fd.get('school'),
          semester: fd.get('semester'),
          schoolYear: fd.get('schoolYear').trim()
        } });
        status.textContent = 'Academic profile updated.';
        button.textContent = 'Save Profile Changes';
      } catch (error) {
        status.textContent = error.message;
        button.textContent = 'Retry';
      } finally {
        button.disabled = false;
      }
    });
  }

  return render();
}
