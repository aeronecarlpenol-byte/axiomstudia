import assert from 'node:assert/strict';
import { recommendations } from '../js/recommend.js';

const subjects = [{id:'a'}, {id:'b'}];
const scale = {minimum:0, maximum:100, passing:75, direction:'higher'};
const rank = (tasks=[], exams=[], sessions=[], courses=subjects, system=scale) =>
  recommendations(courses, tasks, exams, sessions, system, '2026-12-26');
const today = {subjectId:'a', title:'Lab', deadline:'2026-12-26', priority:'medium'};
const urgent = {...today, subjectId:'b', priority:'urgent'};
assert.equal(rank([today,urgent])[0].task, urgent);
assert.equal(rank([today],[{subjectId:'b', date:'2026-12-27'}])[0].subject.id, 'b');
assert.equal(rank([],[],[{subjectId:'a',startTime:'2026-12-26'}])[0].subject.id,'b');
assert.equal(rank([],[],[],[]).length,0);
const records = [subjects[0], {id:'b', grades:{prelim:2}, targetGrade:1.5}];
const lower = {...scale,minimum:1,maximum:5,direction:'lower',passing:3};
const snapshot = JSON.stringify(records);
const picks = rank([],[],[],records,lower);
assert.equal(picks[0].subject.id,'b');
assert.match(picks[0].reason,/70% remaining/);
assert.deepEqual(rank([],[],[],records,lower), picks);
assert.equal(JSON.stringify(records),snapshot);
console.log('Study recommendations passed for priority, exams, history, targets, remaining weights and stable ranking.');
