import { averageGrade, gradeValue, termWeights, meetsGradeTarget } from './grading.js';

// Scores are additive. A deadline today outweighs a long absence or a grade gap.
export function recommendations(subjects, tasks, events, sessions, scale, today) {
  const days = (date) => Math.round((Date.parse(date?.slice(0, 10)) - Date.parse(today)) / 86400000);
  return subjects
    .map((subject) => {
      const matches = (x) => x.subjectId === subject.id;
      const last = sessions
        .filter(matches)
        .map((x) => x.startTime)
        .filter(Boolean)
        .sort()
        .at(-1);
      const age = last ? Math.max(0, -days(last)) : 10;
      let score = Math.min(age, 14);
      let reason = last
        ? age
          ? 'Last studied ' + age + ' days ago.'
          : 'Continue today’s work.'
        : 'Start your first session.';
      const grades = subject.grades || {},
        current = averageGrade(grades, scale);
      const target = gradeValue(subject.targetGrade, scale) ?? scale.passing;
      const remaining = Object.entries(termWeights(scale)).reduce(
        (n, [term, w]) => n + (gradeValue(grades[term], scale) === null ? Number(w) : 0),
        0,
      );
      if (current !== null && remaining && !meetsGradeTarget(current, target, scale)) {
        score += 12 + remaining / 10;
        reason = 'Below your target of ' + target + ' with ' + remaining + '% remaining.';
      }
      const candidates = [];
      for (const t of tasks.filter(matches)) {
        const d = days(t.deadline || t.scheduledDate);
        const priority = { urgent: 18, high: 10, medium: 4 }[t.priority] || 0;
        const weight = priority + (Number.isFinite(d) ? Math.max(0, 55 - 6 * Math.max(0, d)) : 0);
        candidates.push({
          weight,
          task: t,
          reason: t.title + (d < 0 ? ' · overdue' : d === 0 ? ' · today' : d > 0 ? ' · in ' + d + 'd' : ''),
        });
      }
      for (const e of events.filter(matches)) {
        const d = days(e.date);
        if (d >= 0 && d <= 14 && (!e.eventType || e.eventType === 'exam'))
          candidates.push({
            weight: 72 - 5 * d,
            reason: (e.title || 'Exam') + (d ? ' · in ' + d + 'd' : ' · today'),
          });
      }
      const best = candidates.sort((a, b) => b.weight - a.weight)[0];
      if (best?.weight > 0) {
        score += best.weight;
        reason = best.reason;
      }
      return { subject, score, reason, task: best?.weight > 0 ? best.task : null };
    })
    .sort((a, b) => b.score - a.score);
}
