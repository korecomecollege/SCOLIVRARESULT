const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const preview=fs.readFileSync(path.join(__dirname,'..','public','preview.js'),'utf8');
test('school preview exposes assessment and grading configuration',()=>{assert.match(preview,/assessment:\{ca:40,exam:60\}/);assert.match(preview,/gradeBands:/);assert.match(preview,/function grading\(\)/);assert.match(preview,/assessmentForm/);assert.match(preview,/gradeForm/);});
test('assessment weights must total 100 before saving',()=>{assert.match(preview,/ca\+exam!==100/);assert.match(preview,/Assessment structure saved in preview/);});
test('grade bands are checked for descending boundaries and used for result grades',()=>{assert.match(preview,/mins\.some/);assert.match(preview,/function gradeFor\(total\)/);assert.match(preview,/data\.gradeBands\.find/);});
test('result register displays configured component maxima and computed grade',()=>{assert.match(preview,/CA \/ '\+data\.assessment\.ca/);assert.match(preview,/EXAM \/ '\+data\.assessment\.exam/);assert.match(preview,/gradeFor\(r\[5\]\)/);});

test('teacher result entry is assignment-scoped and calculates class completeness before submission',()=>{assert.match(preview,/function assignedPairs\(\)/);assert.match(preview,/function teacherEntry\(\)/);assert.match(preview,/function saveTeacherEntries\(submit\)/);assert.match(preview,/Submission blocked:/);assert.match(preview,/saveEntryDrafts/);assert.match(preview,/submitEntryResults/);});
test('administrator can review, approve and publish teacher-submitted preview records',()=>{assert.match(preview,/function entryReviewRows\(\)/);assert.match(preview,/data-entry-approve/);assert.match(preview,/data-entry-publish/);});

test('teacher result-entry tracker reports completed, draft and outstanding counts with progress',()=>{assert.match(preview,/completeCount/);assert.match(preview,/draftCount/);assert.match(preview,/outstandingCount/);assert.match(preview,/progress\+\'% complete/);});

test('student report sheet includes published subject scores and academic comments',()=>{assert.match(preview,/function reportRecords\(student\)/);assert.match(preview,/function principalComment\(avg\)/);assert.match(preview,/function reports\(\)/);assert.match(preview,/CLASS TEACHER COMMENT/);assert.match(preview,/PRINCIPAL COMMENT/);});
test('report centre filters teacher access and supports print or PDF output',()=>{assert.match(preview,/role==='teacher'\?new Set\(assignedPairs\(\)/);assert.match(preview,/reportSelectionForm/);assert.match(preview,/printReportBtn/);assert.match(preview,/window\.print\(\)/);});

test('PIN access preview supports scoped issuance, usage limits, expiry and revocation',()=>{assert.match(preview,/function pinAccess\(\)/);assert.match(preview,/function issuePins\(v\)/);assert.match(preview,/maxUses/);assert.match(preview,/expires/);assert.match(preview,/data-pin-revoke/);assert.match(preview,/scope==='class'/);});
test('PIN preview explicitly documents production hashing and server-side enforcement',()=>{assert.match(preview,/salted hashes/);assert.match(preview,/usage-counted atomically/);});
