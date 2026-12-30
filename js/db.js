import { isAgendaType, reconcileCalendarEntries } from './calendarClassification.js';
import { GRADE_WEIGHTS } from './grading.js';
import { migrateTaskSchedules, validDateKey } from './taskSchedule.js';
/**
 * Axiom Studia — Academic Operating System Database & State Management
 * Durable local recovery copy; cloud sync is handled separately.
 */

const STORAGE_KEY = (globalThis.axiomScope || '') + 'axiom_studia_database_v16';
const REMOVED_FEATURE_KEYS = ['formulas', 'textbooks', 'inboxItems', 'habits', 'stoicQuotes', 'motivationReminders'];
const DEFAULT_GRADING_SYSTEM = {
  minimum: 1, maximum: 10, passing: 5, direction: 'higher',
  weights: GRADE_WEIGHTS
};

function cleanWorkspace(data) {
  reconcileCalendarEntries(data);
  if (data.userProfile) delete data.userProfile.studentId;
  REMOVED_FEATURE_KEYS.forEach(key => delete data[key]);
  data.gradingSystem = { ...DEFAULT_GRADING_SYSTEM, ...(data.gradingSystem || {}),
    weights: { ...GRADE_WEIGHTS, ...(data.gradingSystem?.weights || {}) } };
  return data;
}

function removeLegacyStudentIds() {
  if (globalThis.axiomScope) return;
  for (let index = 0; index < (localStorage.length || 0); index++) {
    const key = localStorage.key(index);
    if (key === STORAGE_KEY || !/^axiom_studia_database_v\d+$/.test(key || '')) continue;
    try {
      const legacy = JSON.parse(localStorage.getItem(key));
      if (legacy?.userProfile && Object.hasOwn(legacy.userProfile, 'studentId')) {
        delete legacy.userProfile.studentId;
        localStorage.setItem(key, JSON.stringify(legacy));
      }
    } catch { /* Keep unreadable or unwritable recovery data intact. */ }
  }
}
// Existing browser data is the user's workspace. Never clear it during startup.
const INITIAL_DATABASE = {
  version: 16,
  userProfile: {
    name: '',
    section: '',
    preferredName: '',
    school: '',
    major: '',
    term: '',
    schoolYear: '',
    semester: '',
    purposeStatement: ''
  },
  subjects: [],
  topics: [],
  tasks: [],
  resources: [],
  resourceFolders: [],
  focusSessions: [],
  exams: [],
  examWeekSchedule: [],
  holidays: [],
  examWeeks: [],
  gradeDeadlines: [],
  academicEvents: [],
  gradingSystem: DEFAULT_GRADING_SYSTEM,
  meditationSessions: [],
  controlItems: { within: [], outside: [] },
  voluntaryDiscomforts: [],
  stoicReflections: [],
  stoicJournals: [],
  morningReflections: [],
  eveningReflections: [],
  mentalCheckIns: [],
  stoicLessons: [],
  dailyReflections: []
};

// A cloud snapshot may predate fields introduced in the current local schema.
function fillMissingFields(data) {
  for (const [key, value] of Object.entries(INITIAL_DATABASE)) {
    if (data[key] === undefined) data[key] = JSON.parse(JSON.stringify(value));
  }
}

class Database {
  constructor() {
    this.subscribers = new Set();
    this.data = this.load();
  }

  load() {
    try {
      // Prefer the current workspace; older versions remain untouched and are
      // copied forward only when this browser has no current-version record.
      let stored = localStorage.getItem(STORAGE_KEY);
      if (!stored && !globalThis.axiomScope) {
        const legacyKeys = Array.from({ length: localStorage.length || 0 }, (_, index) => localStorage.key(index))
          .filter(key => /^axiom_studia_database_v\d+$/.test(key || '') && key !== STORAGE_KEY)
          .sort((a, b) => Number(b.match(/\d+$/)[0]) - Number(a.match(/\d+$/)[0]));
        for (const key of legacyKeys) {
          try {
            const candidate = JSON.parse(localStorage.getItem(key));
            if (Array.isArray(candidate?.subjects) && Array.isArray(candidate?.tasks)) {
              stored = JSON.stringify(candidate);
              break;
            }
          } catch { /* Leave unreadable legacy entries in place for recovery. */ }
        }
      }
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && Array.isArray(parsed.subjects) && Array.isArray(parsed.tasks)) {
          this.cloudState = parsed.__axiomCloud;
          delete parsed.__axiomCloud;
          const hadRemovedData = REMOVED_FEATURE_KEYS.some(key => key in parsed) || Object.hasOwn(parsed.userProfile || {}, 'studentId');
          const classifiedCalendar = reconcileCalendarEntries(parsed);
          cleanWorkspace(parsed);
          const migratedTaskSchedules = migrateTaskSchedules(parsed);
          fillMissingFields(parsed);
          for (const [field, key] of Object.entries({ studyActivity: 'axiom_study_activity', pdfProgress: 'axiom_pdf_progress', pdfBookmarks: 'axiom_pdf_bookmarks' })) {
            if (!globalThis.axiomScope && parsed[field] === undefined) {
              try { parsed[field] = JSON.parse(localStorage.getItem(key) || 'null'); } catch {}
            }
          }
          let migratedPeriods = false;
          // Both screens already share these IDs. Pin legacy periods in place;
          // never recreate subjects or rewrite their linked study records.
          for (const subject of parsed.subjects) {
            if (!subject.academicPeriod) {
              subject.academicPeriod = this.getAcademicPeriod({
                ...parsed.userProfile,
                semester: subject.semester ?? parsed.userProfile.semester ?? parsed.userProfile.term,
                schoolYear: subject.schoolYear ?? parsed.userProfile.schoolYear
              });
              migratedPeriods = true;
            }
          }
          if (hadRemovedData || migratedPeriods || migratedTaskSchedules || classifiedCalendar) this.save(parsed);
          else removeLegacyStudentIds();
          return parsed;
        }
      }
    } catch (e) {
      // Preserve the exact unreadable record before creating a working copy.
      try {
        const original = localStorage.getItem(STORAGE_KEY);
        if (original) localStorage.setItem(`${STORAGE_KEY}_recovery_${Date.now()}`, original);
      } catch {
        // If even the recovery copy fails, do not overwrite the original.
        this.lastSaveError = e;
        return JSON.parse(JSON.stringify(INITIAL_DATABASE));
      }
      console.warn('Could not read local data; the original was kept for recovery', e);
    }
    const cloned = JSON.parse(JSON.stringify(INITIAL_DATABASE));
    this.save(cloned);
    return cloned;
  }

  save(data = this.data) {
    try {
      fillMissingFields(data);
      migrateTaskSchedules(data);
      // Scrub retired profile fields from local migrations and cloud hydration.
      if (data.userProfile) delete data.userProfile.studentId;
      reconcileCalendarEntries(data);
      this.beforeSave?.();
      // The local revision and data share one atomic storage write. Another tab
      // cannot make these edits appear to belong to a newer cloud revision.
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cloudState
        ? { ...data, __axiomCloud: this.cloudState } : data));
      removeLegacyStudentIds();
      this.lastSaveError = null;
    } catch (e) {
      this.lastSaveError = e;
      console.error("Failed to save database to localStorage", e);
    }
    this.notify();
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  notify() {
    for (const listener of this.subscribers) {
      try {
        listener(this.data);
      } catch (err) {
        console.error("Subscriber notification error", err);
      }
    }
  }

  // --- Entities Read/Write Helpers ---

  // User Profile
  getUserProfile() { return this.data.userProfile; }
  getAcademicPeriod(profile = this.getUserProfile() || {}) {
    const semester = String(profile.semester || profile.term || '');
    const match = semester.match(/\b([123])(?:st|nd|rd)?\b/i);
    const labels = ['1st Semester', '2nd Semester', '3rd Semester'];
    return {
      semester: match ? labels[Number(match[1]) - 1] : semester,
      schoolYear: profile.schoolYear || semester.match(/\b\d{4}\s*[–—-]\s*\d{4}\b/)?.[0] || ''
    };
  }
  updateUserProfile(updates) {
    const previous = this.getAcademicPeriod();
    const next = this.getAcademicPeriod({ ...this.data.userProfile, ...updates });
    if (previous.semester !== next.semester || previous.schoolYear !== next.schoolYear) {
      // Legacy grades were implicitly tied to the old profile. Record that
      // association once, before changing the selected academic period.
      this.data.subjects.forEach(subject => {
        if (!subject.academicPeriod) {
          subject.academicPeriod = this.getAcademicPeriod({
            semester: subject.semester ?? previous.semester,
            schoolYear: subject.schoolYear ?? previous.schoolYear
          });
        }
      });
    }
    this.data.userProfile = { ...this.data.userProfile, ...updates };
    this.save();
  }

  getGradingSystem() { return this.data.gradingSystem || DEFAULT_GRADING_SYSTEM; }
  updateGradingSystem(settings) {
    const previous = this.getGradingSystem();
    const weights = { ...previous.weights, ...settings.weights };
    const values = Object.values(weights);
    if (!Number.isFinite(settings.minimum) || !Number.isFinite(settings.maximum) || !(settings.maximum > settings.minimum) || !Number.isFinite(settings.passing) || settings.passing < settings.minimum || settings.passing > settings.maximum ||
      !['higher', 'lower'].includes(settings.direction) || values.some(value => !Number.isFinite(value) || value < 0) || Math.abs(values.reduce((sum, value) => sum + value, 0) - 100) > 1e-8) return false;
    this.data.gradingSystem = { ...settings, weights };
    this.save();
    return true;
  }

  // Subjects
  getSubjects() { return this.data.subjects; }
  getLastResourceId(subjectId) { return this.data.lastResourceBySubject?.[subjectId] || null; }
  setLastResourceId(subjectId, resourceId) {
    this.data.lastResourceBySubject ||= {};
    this.data.lastResourceBySubject[subjectId] = resourceId;
    this.save();
  }
  getSubjectsForPeriod(period = this.getAcademicPeriod()) {
    return this.getSubjects().filter(subject => {
      const own = this.getSubjectPeriod(subject);
      return own.semester === period.semester && own.schoolYear === period.schoolYear;
    });
  }
  getSubjectPeriod(subject) {
    return this.getAcademicPeriod(subject.academicPeriod || {
      semester: subject.semester ?? this.getAcademicPeriod().semester,
      schoolYear: subject.schoolYear ?? this.getAcademicPeriod().schoolYear
    });
  }
  getSubjectById(id) { return this.data.subjects.find(s => s.id === id); }
  addSubject(subject) {
    subject.id = 'sub-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    subject.academicPeriod ??= this.getAcademicPeriod();
    this.data.subjects.push(subject);
    this.save();
    return subject;
  }
  updateSubject(id, updates) {
    const idx = this.data.subjects.findIndex(s => s.id === id);
    if (idx !== -1) {
      if (updates.grades && !this.data.subjects[idx].academicPeriod) {
        const subject = this.data.subjects[idx];
        subject.academicPeriod = this.getAcademicPeriod({
          semester: subject.semester ?? this.getAcademicPeriod().semester,
          schoolYear: subject.schoolYear ?? this.getAcademicPeriod().schoolYear
        });
      }
      this.data.subjects[idx] = { ...this.data.subjects[idx], ...updates };
      this.save();
    }
  }
  deleteSubject(id) {
    this.data.subjects = this.data.subjects.filter(s => s.id !== id);
    this.data.topics = this.data.topics.filter(t => t.subjectId !== id);
    this.data.tasks = this.data.tasks.filter(t => t.subjectId !== id);
    this.save();
  }
  clearSubjects() {
    const count = this.data.subjects.length;
    this.data.subjects = [];
    this.data.topics = [];
    this.data.tasks = [];
    this.save();
    return count;
  }

  // Topics
  getTopics(subjectId = null) {
    if (subjectId) return this.data.topics.filter(t => t.subjectId === subjectId);
    return this.data.topics;
  }
  clearTopics(subjectId = null) {
    let count = 0;
    if (subjectId) {
      count = this.data.topics.filter(t => t.subjectId === subjectId).length;
      this.data.topics = this.data.topics.filter(t => t.subjectId !== subjectId);
    } else {
      count = this.data.topics.length;
      this.data.topics = [];
    }
    this.save();
    return count;
  }
  getTopicById(id) { return this.data.topics.find(t => t.id === id); }
  addTopic(topic) {
    topic.id = topic.id || 'top-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
    topic.mastery = topic.mastery || 3;
    topic.reviewStatus = topic.reviewStatus || 'developing';
    this.data.topics.push(topic);
    this.save();
    return topic;
  }
  updateTopic(id, updates) {
    const idx = this.data.topics.findIndex(t => t.id === id);
    if (idx !== -1) {
      this.data.topics[idx] = { ...this.data.topics[idx], ...updates };
      this.save();
    }
  }

  // Tasks
  getTasks() { return this.data.tasks.filter(task => !isAgendaType(task.eventType || task.taskType)); }
  getTaskById(id) { return this.data.tasks.find(t => t.id === id); }
  getTasksBySubject(subjectId) { return this.getTasks().filter(t => t.subjectId === subjectId); }
  getOverdueTasks() {
    return this.getTasks().filter(t => t.status !== 'completed' && this.getTaskDeadlineStatus(t)==='overdue');
  }

  getTodayDate(d = new Date()) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  isSameLocalDate(dateInput, targetDateStr = this.getTodayDate()) {
    if (!dateInput) return false;
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return false;
    return this.getTodayDate(d) === targetDateStr;
  }

  getTasksDueToday() {
    const today = this.getTodayDate();
    return this.getTasks().filter(t => t.status !== 'completed' && t.deadline && this.isSameLocalDate(t.deadline, today));
  }
  getTasksDueIn(days) {
    const now = Date.now();
    const cutoff = now + days * 86400000;
    return this.getTasks().filter(t => {
      if (t.status === 'completed' || !t.deadline) return false;
      const d = new Date(t.deadline).getTime();
      return d >= now && d <= cutoff;
    });
  }
  getTaskDeadlineStatus(task) {
    if (!task || isAgendaType(task.eventType || task.taskType)) return 'no_deadline';
    if (task.status === 'completed') return 'completed';
    if (!task.deadline) return 'no_deadline';

    const deadlineDate = new Date(/^\d{4}-\d{2}-\d{2}$/.test(task.deadline)?task.deadline+'T00:00:00':task.deadline);
    if (isNaN(deadlineDate.getTime())) return 'no_deadline';

    const now = new Date();
    // Midnight comparison in local time
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const deadlineDayMidnight = new Date(deadlineDate.getFullYear(), deadlineDate.getMonth(), deadlineDate.getDate()).getTime();
    const diffDays = Math.round((deadlineDayMidnight - todayMidnight) / 86400000);

    // Exact moment comparison for overdue vs today
    if (deadlineDate.getTime() < now.getTime()) {
      if (diffDays === 0) return 'due_today'; // still due today even if past current hour
      return 'overdue';
    }
    if (diffDays === 0) return 'due_today';
    if (diffDays === 1) return 'due_tomorrow';
    return 'upcoming';
  }

  // --- Study Activity Tracking for Continue Studying ---
  getStudyActivity() {
    return this.data.studyActivity || null;
  }

  recordStudyActivity(activity) {
    if (!activity || !activity.type) return;
    try {
      const current = this.getStudyActivity() || {};
      const updated = {
        ...(current.subjectId === activity.subjectId ? current : {}),
        ...activity,
        updatedAt: Date.now()
      };
      this.data.studyActivity = updated;
      this.save();
    } catch (e) {
      console.warn('Failed to record study activity', e);
    }
  }

  getContinueStudyingDestination() {
    // 1. Check explicitly recorded study activity (e.g. last opened PDF, task, or subject)
    const recorded = this.getStudyActivity();
    if (recorded && recorded.subjectId) {
      const subject = this.getSubjectById(recorded.subjectId);
      if (subject) {
        // If resource is specified, check if it still exists
        let validResource = null;
        if (recorded.resourceId) {
          const res = (this.getResources() || []).find(r => r.id === recorded.resourceId);
          if (res && res.subjectId === subject.id) validResource = res;
        }
        return {
          subject,
          resource: validResource,
          pdfFilename: ['youtube', 'playlist', 'youtube_video', 'youtube_playlist'].includes(validResource?.type) ? null : (recorded.pdfFilename || (validResource ? validResource.title : null)),
          playbackPosition: validResource?.lastPlaybackPosition || 0,
          page: recorded.page || 1,
          scale: recorded.scale || 1.0,
          taskId: recorded.taskId || null,
          reason: ['youtube', 'playlist', 'youtube_video', 'youtube_playlist'].includes(validResource?.type) ? 'Continue Lecture' : recorded.pdfFilename || validResource ? 'Continue Document Reading' : 'Resume Subject Workspace',
          source: 'recorded'
        };
      }
    }

    // 2. Check latest focus session
    const sessions = this.getFocusSessions() || [];
    if (sessions.length > 0) {
      const latest = sessions[0];
      if (latest && latest.subjectId) {
        const subject = this.getSubjectById(latest.subjectId);
        if (subject) {
          const task = latest.taskId ? this.getTaskById(latest.taskId) : null;
          return {
            subject,
            task,
            taskId: task?.id || null,
            reason: task ? `Continue: ${task.title}` : `Study ${subject.code}`,
            source: 'session'
          };
        }
      }
    }

    // 3. Check most urgent pending task
    const overdue = this.getOverdueTasks();
    if (overdue.length > 0) {
      const task = overdue[0];
      const subject = this.getSubjectById(task.subjectId);
      if (subject) {
        return {
          subject,
          task,
          taskId: task.id,
          reason: `Overdue Priority: ${task.title}`,
          source: 'overdue_task'
        };
      }
    }

    const todayTasks = this.getTasksDueToday();
    if (todayTasks.length > 0) {
      const task = todayTasks[0];
      const subject = this.getSubjectById(task.subjectId);
      if (subject) {
        return {
          subject,
          task,
          taskId: task.id,
          reason: `Due Today: ${task.title}`,
          source: 'today_task'
        };
      }
    }

    // 4. Default to primary subject
    const subjects = this.getSubjects();
    if (subjects.length > 0) {
      const primary = subjects[0];
      return {
        subject: primary,
        reason: `Open ${primary.code} Workspace`,
        source: 'default'
      };
    }

    return null;
  }
  getProgressSummary() {
    const today = this.getTodayDate();
    const todaySessions = this.data.focusSessions.filter(s => s.startTime && this.isSameLocalDate(s.startTime, today));
    const now = Date.now();
    const sevenDaysAgo = now - (7 * 24 * 60 * 60 * 1000);
    const weekSessions = this.data.focusSessions.filter(s => s.startTime && new Date(s.startTime).getTime() >= sevenDaysAgo);
    const studyTimeTodayMins = todaySessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
    const studyTimeWeekMins = weekSessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
    const allTasks = this.getTasks();
    const completedToday = allTasks.filter(t => t.status === 'completed' && (!t.completedAt || this.isSameLocalDate(t.completedAt, today))).length;
    const totalActive = allTasks.filter(t => t.status !== 'completed').length;
    const subjectProgress = this.data.subjects.map(sub => {
      const subTasks = allTasks.filter(t => t.subjectId === sub.id);
      const done = subTasks.filter(t => t.status === 'completed').length;
      return { subjectId: sub.id, code: sub.code, color: sub.color, total: subTasks.length, done };
    }).filter(sp => sp.total > 0);
    return { completedToday, totalActive, studyTimeTodayMins, studyTimeWeekMins, subjectProgress };
  }
  addTask(task) {
    task.id = 'task-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    task.scheduledDate = validDateKey(task.scheduledDate) ? task.scheduledDate : this.getTodayDate();
    task.deadline ||= task.scheduledDate;
    task.status = task.status || 'not_started';
    task.subtasks = task.subtasks || [];
    task.submissionChecklist = task.submissionChecklist || [];
    task.externalLinks = task.externalLinks || [];
    task.attachedResources = task.attachedResources || [];
    task.taskType = task.taskType || 'assignment';
    task.notes = task.notes || '';
    this.data.tasks.unshift(task);
    this.save();
    return task;
  }
  updateTask(id, updates) {
    if (updates.scheduledDate === null) updates = { ...updates, scheduledDate: this.getTodayDate() };
    if (Object.hasOwn(updates, 'deadline') && !updates.deadline) {
      updates = { ...updates, deadline: updates.scheduledDate || this.getTodayDate() };
    }
    if (updates.taskType) updates = { ...updates, eventType: updates.taskType };
    if (Object.hasOwn(updates, 'scheduledDate') && updates.scheduledDate !== null && !validDateKey(updates.scheduledDate)) return;
    const idx = this.data.tasks.findIndex(t => t.id === id);
    if (idx !== -1) {
      const previous=this.data.tasks[idx];
      const task=this.data.tasks[idx]={...previous,...updates};
      if(updates.status==='completed' && previous.status!=='completed' && [1,7].includes(task.repeatDays) && !task.nextOccurrence){
        const shift=value=>{
          const day=new Date((value||this.getTodayDate()).slice(0,10)+'T12:00:00');
          day.setDate(day.getDate()+task.repeatDays);
          return this.getTodayDate(day)+(value?.slice(10)||'');
        };
        const next={...task,status:'not_started',completedAt:null,
          scheduledDate:shift(task.scheduledDate),deadline:shift(task.deadline),
          subtasks:(task.subtasks||[]).map(item=>({...item,completed:false})),
          submissionChecklist:(task.submissionChecklist||[]).map(item=>({...item,checked:false}))};
        task.nextOccurrence=next.id='task-'+Date.now()+'-'+Math.random().toString(36).slice(2,9);
        this.data.tasks.unshift(next);
      }
      this.save();
    }
  }
  restoreTask(task) {
    if(!task?.id||this.getTaskById(task.id))return;
    this.data.tasks.unshift(task);
    this.save();
  }
  deleteTask(id) {
    this.data.tasks = this.data.tasks.filter(t => t.id !== id);
    this.save();
  }

  clearCompletedTasks() {
    const beforeCount = this.data.tasks.length;
    this.data.tasks = this.data.tasks.filter(t => t.status !== 'completed');
    this.save();
    return beforeCount - this.data.tasks.length;
  }

  clearAllTasks() {
    const count = this.data.tasks.length;
    this.data.tasks = [];
    this.save();
    return count;
  }

  clearCalendarDeadlines({ mode = 'all', dateKey = null } = {}) {
    let clearedCount = 0;

    if (mode === 'date' && dateKey) {
      this.data.tasks.forEach(t => {
        if (t.deadline && t.deadline.split('T')[0] === dateKey) {
          t.deadline = '';
          clearedCount++;
        }
      });
      const beforeExams = this.data.exams.length;
      this.data.exams = this.data.exams.filter(e => e.date && e.date.split('T')[0] !== dateKey);
      clearedCount += (beforeExams - this.data.exams.length);

      this.data.topics.forEach(top => {
        if (top.reviewDate === dateKey) {
          top.reviewDate = '';
          clearedCount++;
        }
      });
    } else if (mode === 'completed') {
      this.data.tasks.forEach(t => {
        if (t.status === 'completed' && t.deadline) {
          t.deadline = '';
          clearedCount++;
        }
      });
    } else if (mode === 'all') {
      this.data.tasks.forEach(t => {
        if (t.deadline) {
          t.deadline = '';
          clearedCount++;
        }
      });
      clearedCount += this.data.exams.length;
      this.data.exams = [];
      this.data.topics.forEach(top => {
        if (top.reviewDate) {
          top.reviewDate = '';
          clearedCount++;
        }
      });
    }

    this.save();
    return clearedCount;
  }

  // Resources
  getResources() { return this.data.resources; }
  getResourceFolders() { return this.data.resourceFolders || []; }
  addResourceFolder(name, subjectId = null) {
    const title = String(name || '').trim();
    if (!title) return null;
    const folder = { id: 'folder-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10), title, subjectId };
    this.data.resourceFolders = [...this.getResourceFolders(), folder];
    this.save();
    return folder;
  }
  renameResourceFolder(id, name) {
    const title = String(name || '').trim();
    const folder = this.getResourceFolders().find(folder => folder.id === id);
    if (!folder || !title) return false;
    folder.title = title;
    this.save();
    return true;
  }
  deleteResourceFolder(id) {
    this.data.resourceFolders = this.getResourceFolders().filter(folder => folder.id !== id);
    this.data.resources = this.data.resources.map(resource => resource.folderId === id ? { ...resource, folderId: null } : resource);
    this.save();
  }
  addResource(resource) {
    const savedId = (entry, kind) => {
      if (entry[kind]) return entry[kind];
      try {
        const url = new URL(entry.url || entry.youtubeUrl);
        if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be', 'www.youtu.be'].includes(url.hostname)) return null;
        if (kind === 'playlistId') return url.searchParams.get('list');
        return url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).at(-1);
      } catch (_) { return null; }
    };
    const canonicalUrl = value => {
      try { return new URL(value).href; } catch { return null; }
    };
    const url = canonicalUrl(resource.url);
    const existing = this.data.resources.find(saved => {
      if (saved.subjectId !== resource.subjectId) return false;
      if (resource.pdfFingerprint) return saved.pdfFingerprint === resource.pdfFingerprint;
      if (resource.playlistId) {
        const videoId = savedId(saved, 'videoId');
        return savedId(saved, 'playlistId') === resource.playlistId &&
          (!resource.videoId || videoId === resource.videoId);
      }
      if (resource.videoId) return !savedId(saved, 'playlistId') && savedId(saved, 'videoId') === resource.videoId;
      return url && canonicalUrl(saved.url) === url;
    });
    if (existing) return existing;
    resource.id = 'res-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    this.data.resources.push(resource);
    this.save();
    return resource;
  }
  deleteResource(id) {
    this.data.resources = this.data.resources.filter(r => r.id !== id);
    this.save();
  }
  updateResource(id, updates) {
    const idx = this.data.resources.findIndex(r => r.id === id);
    if (idx !== -1) {
      this.data.resources[idx] = { ...this.data.resources[idx], ...updates };
      this.save();
    }
  }

  // Focus Sessions
  finishCheckpoint(id) {
    const sessions=this.data.focusSessions;
    const session=sessions.find(item=>item.id===id && item.inProgress);
    if(!session)return;
    // A reset ends the checkpoint without completing its associated task.
    if(session.durationSeconds===0)sessions.splice(sessions.indexOf(session),1);
    else {
      delete session.inProgress;
      delete session.awaitingStudyLog;
    }
    this.save();
  }
  getFocusSessions() { return this.data.focusSessions; }
  addFocusSession(session, { recordOnly = false, progress = false } = {}) {
    const start = new Date(session.startTime).getTime();
    const existing = this.data.focusSessions.find(saved => (session.id && saved.id === session.id) ||
      (session.startTime && Number.isFinite(start) && new Date(saved.startTime).getTime() === start &&
        (saved.subjectId ?? null) === (session.subjectId ?? null) &&
        (saved.topicId ?? null) === (session.topicId ?? null) &&
        (saved.taskId ?? null) === (session.taskId ?? null)));
    if (existing && !existing.inProgress && (recordOnly || !existing.awaitingStudyLog)) return existing;
    if (progress && existing && !existing.inProgress) return existing;
    if (progress && existing && existing.durationSeconds === session.durationSeconds &&
        existing.subjectId === session.subjectId && existing.topicId === session.topicId &&
        existing.taskId === session.taskId) return existing;
    session = { ...session, id: existing?.id || session.id || 'sess-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) };
    if (existing) this.data.focusSessions[this.data.focusSessions.indexOf(existing)] = session;
    else this.data.focusSessions.unshift(session);
    if (recordOnly || progress) {
      if (progress) session.inProgress = true;
      else delete session.inProgress;
      session.awaitingStudyLog = true;
      this.save();
      return session;
    }
    delete session.awaitingStudyLog;
    delete session.inProgress;

    // Auto-update topic last studied & review date
    if (session.topicId) {
      const topic = this.getTopicById(session.topicId);
      if (topic) {
        const today = new Date().toISOString().split('T')[0];
        const nextReview = new Date(Date.now() + 4 * 86400000).toISOString().split('T')[0];
        let newMastery = topic.mastery;
        if (session.confidence >= 4 && newMastery < 5) newMastery += 1;
        if (session.confidence <= 2 && newMastery > 1) newMastery -= 1;
        this.updateTopic(topic.id, {
          lastStudied: today,
          reviewDate: nextReview,
          mastery: newMastery,
          reviewStatus: newMastery >= 4 ? 'mastered' : (newMastery === 3 ? 'developing' : 'needs_review')
        });
      }
    }

    // Auto-update task if marked completed
    if (session.taskId && session.completedGoal === 'finished') {
      const task = this.getTaskById(session.taskId);
      if (task) {
        this.updateTask(task.id, { status: 'completed' });
      }
    }

    this.save();
    return session;
  }

  // Exams
  getExams() {
    return [...(this.data.exams || [])].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }
  getExamById(id) {
    return (this.data.exams || []).find(e => e.id === id);
  }
  addExam(exam) {
    exam.id ||= 'exam-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    if (!this.data.exams) this.data.exams = [];
    this.data.exams.push(exam);
    this.save();
    return exam;
  }
  updateExam(id, updates) {
    const idx = (this.data.exams || []).findIndex(e => e.id === id);
    if (idx !== -1) {
      this.data.exams[idx] = { ...this.data.exams[idx], ...updates };
      this.save();
    }
  }
  deleteExam(id) {
    this.data.exams = (this.data.exams || []).filter(e => e.id !== id);
    this.save();
  }

  // Holidays, exam weeks, and academic calendar
  getHolidays() { return this.data.holidays || []; }
  getExamWeeks() { return this.data.examWeeks || []; }
  getGradeDeadlines() { return this.data.gradeDeadlines || []; }
  getAcademicEvents() { return this.data.academicEvents || []; }
  getExamWeekSchedule() { return this.data.examWeekSchedule || INITIAL_DATABASE.examWeekSchedule; }

  /**
   * Expand multi-day academic events into per-day entries for calendar event map.
   * Returns array of { date: "YYYY-MM-DD", name, category, icon }
   */
  getAcademicEventDays() {
    const days = [];
    for (const ae of this.getAcademicEvents()) {
      const startParts = ae.startDate.split('-');
      const endParts = (ae.endDate || ae.startDate).split('-');
      const start = new Date(parseInt(startParts[0], 10), parseInt(startParts[1], 10) - 1, parseInt(startParts[2], 10));
      const end   = new Date(parseInt(endParts[0], 10), parseInt(endParts[1], 10) - 1, parseInt(endParts[2], 10));
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        days.push({
          date: this.getTodayDate(d),
          name: ae.name,
          category: ae.category,
          icon: ae.icon || '📌'
        });
      }
    }
    return days;
  }

  /**
   * Expand examWeeks into per-day entries for calendar event map.
   * Returns array of { date: "YYYY-MM-DD", name, term }
   */
  getExamWeekDays() {
    const days = [];
    for (const ew of this.getExamWeeks()) {
      const startParts = ew.startDate.split('-');
      const endParts = ew.endDate.split('-');
      const start = new Date(parseInt(startParts[0], 10), parseInt(startParts[1], 10) - 1, parseInt(startParts[2], 10));
      const end   = new Date(parseInt(endParts[0], 10), parseInt(endParts[1], 10) - 1, parseInt(endParts[2], 10));
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        days.push({
          date: this.getTodayDate(d),
          name: `${ew.name} (${ew.term})`,
          term: ew.term
        });
      }
    }
    return days;
  }

  // Daily Reflection
  getDailyReflections() { return this.data.dailyReflections || []; }
  getTodayReflection() {
    const today = this.getTodayDate();
    return (this.data.dailyReflections || []).find(r => r.date === today) || null;
  }
  saveDailyReflection(ref) {
    if (!this.data.dailyReflections) this.data.dailyReflections = [];
    const today = this.getTodayDate();
    const existingIndex = this.data.dailyReflections.findIndex(r => r.date === today);
    const item = {
      id: existingIndex >= 0 ? this.data.dailyReflections[existingIndex].id : 'dref-' + Date.now(),
      date: today,
      control: ref.control || '',
      importantThing: ref.importantThing || '',
      obstacle: ref.obstacle || '',
      response: ref.response || '',
      grateful: ref.grateful || '',
      updatedAt: new Date().toISOString()
    };
    if (existingIndex >= 0) {
      this.data.dailyReflections[existingIndex] = item;
    } else {
      this.data.dailyReflections.unshift(item);
    }
    this.save();
    return item;
  }
  deleteDailyReflection(id) {
    this.data.dailyReflections = (this.data.dailyReflections || []).filter(r => r.id !== id);
    this.save();
  }

  // Stoic Lessons
  getStoicLessons() { return this.data.stoicLessons || INITIAL_DATABASE.stoicLessons; }
  getStoicLessonByPillar(pillar) {
    return this.getStoicLessons().find(l => l.pillar.toLowerCase() === (pillar || '').toLowerCase()) || null;
  }

  // Mind Suite
  getControlItems() { return this.data.controlItems; }
  addControlItem(type, text) {
    const item = { id: 'c-' + Date.now(), text };
    if (type === 'within') this.data.controlItems.within.push(item);
    else this.data.controlItems.outside.push(item);
    this.save();
    return item;
  }
  deleteControlItem(type, id) {
    if (type === 'within') {
      this.data.controlItems.within = this.data.controlItems.within.filter(i => i.id !== id);
    } else {
      this.data.controlItems.outside = this.data.controlItems.outside.filter(i => i.id !== id);
    }
    this.save();
  }

  getVoluntaryDiscomforts() { return this.data.voluntaryDiscomforts; }
  toggleDiscomfort(id) {
    const item = this.data.voluntaryDiscomforts.find(d => d.id === id);
    if (item) {
      item.completed = !item.completed;
      this.save();
    }
  }

  getStoicReflections() { return this.data.stoicReflections; }
  addStoicReflection(reflection) {
    reflection.id = 'sr-' + Date.now();
    reflection.date = new Date().toISOString().split('T')[0];
    this.data.stoicReflections.unshift(reflection);
    this.save();
    return reflection;
  }

  getStoicJournals() { return this.data.stoicJournals; }
  addStoicJournal(journal) {
    journal.id = 'sj-' + Date.now();
    journal.date = new Date().toISOString().split('T')[0];
    this.data.stoicJournals.unshift(journal);
    this.save();
    return journal;
  }

  getMorningReflections() { return this.data.morningReflections; }
  addMorningReflection(ref) {
    ref.id = 'mr-' + Date.now();
    ref.date = new Date().toISOString().split('T')[0];
    this.data.morningReflections.unshift(ref);
    this.save();
    return ref;
  }

  getEveningReflections() { return this.data.eveningReflections; }
  addEveningReflection(ref) {
    ref.id = 'er-' + Date.now();
    ref.date = new Date().toISOString().split('T')[0];
    this.data.eveningReflections.unshift(ref);
    this.save();
    return ref;
  }

  getMentalCheckIns() { return this.data.mentalCheckIns; }
  addMentalCheckIn(checkin) {
    checkin.id = 'mc-' + Date.now();
    checkin.date = new Date().toISOString().split('T')[0];
    this.data.mentalCheckIns.unshift(checkin);
    this.save();
    return checkin;
  }

}

export const db = new Database();
