const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('university ranking renders at most three real results with adaptive first/rest layout', () => {
  const feed = read('frontend/assets/js/portfolio/portfolio-feed.js');
  const css = read('frontend/assets/css/global.css');
  assert.match(feed, /\/api\/v1\/portfolios\/university-ranking/);
  assert.match(feed, /items\.slice\(0, 3\)/);
  assert.match(feed, /className = 'popular-rest'/);
  assert.match(feed, /portfolioCount/);
  assert.match(feed, /university-mark-fallback/);
  assert.match(css, /\.popular-layout\[data-rank-count="1"\]/);
  assert.match(css, /\.popular-rank-2\s*\{[^}]*var\(--yellow\)/s);
  assert.match(css, /\.popular-rank-3\s*\{[^}]*#7bb8f2/s);
});

test('Portfolio Hub public filters use the live catalog and filter real string IDs', () => {
  const page = read('frontend/Portfolio.html');
  const feed = read('frontend/assets/js/portfolio/portfolio-feed.js');
  const css = read('frontend/assets/css/global.css');
  assert.match(page, /id="portfolio-filter-university"/);
  assert.match(page, /id="portfolio-filter-faculty"/);
  assert.match(feed, /fillSelect\(filterUniversity, catalog\.universities/);
  assert.match(feed, /String\(portfolio\.universityId \|\| ''\) === filterUniversity\.value/);
  assert.match(feed, /String\(portfolio\.facultyId \|\| ''\) === filterFaculty\.value/);
  assert.match(feed, /filterFaculty\.value = ''/);
  assert.doesNotMatch(feed, /filters\.hidden = true/);
  assert.match(css, /\.portfolio-feed-panel\s*\{[^}]*background: var\(--soft\)/s);
  assert.match(css, /\.portfolio-grid\s*\{[^}]*repeat\(4, minmax\(0, 1fr\)\)/s);
});

test('cover and item uploaders share the same dropzone and cover help is outside it', () => {
  const page = read('frontend/Portfolio.html');
  const css = read('frontend/assets/css/global.css');
  const cover = page.indexOf('class="portfolio-dropzone portfolio-cover-dropzone"');
  const helper = page.indexOf('class="portfolio-cover-format"');
  assert.ok(cover >= 0 && helper > cover);
  assert.match(page, /id="portfolio-images-dropzone" class="portfolio-dropzone"/);
  assert.match(css, /\.portfolio-dropzone\s*\{[^}]*border: 1px dashed/s);
  assert.match(css, /\.portfolio-cover-format\s*\{[^}]*font-size: var\(--font-caption\)/s);
});

test('Exam countdowns use compact light cards and retain the unverified schedule notice', () => {
  const page = read('frontend/Exam Library.html');
  const css = read('frontend/assets/css/global.css');
  assert.match(page, /กำหนดการนับถอยหลังเป็นข้อมูลที่ตั้งค่าไว้ในหน้าเว็บ และยังไม่ได้ยืนยันจาก API/);
  assert.match(css, /\.exam-countdown-card\s*\{[^}]*background: #fff/s);
  assert.match(css, /\.exam-countdown-units>div\s*\{[^}]*background: #eaf3ff/s);
  assert.match(css, /\.exam-countdown-units strong\s*\{[^}]*color: var\(--blue\)/s);
  assert.match(css, /\.exam-countdowns\s*\{[^}]*repeat\(3, minmax\(0, 1fr\)\)/s);
});

test('Profile and Social Feed share discovery widgets without stale API placeholders', () => {
  const profile = read('frontend/profile.html');
  const social = read('frontend/Social Community.html');
  const recs = read('frontend/assets/js/community-recommendations.js');
  for (const page of [profile, social]) {
    assert.equal((page.match(/assets\/js\/community-discovery\.js/g) || []).length, 1);
    assert.equal((page.match(/assets\/js\/community-recommendations\.js/g) || []).length, 1);
    assert.match(page, /id="social-recommended-users" class="suggested-users"/);
    assert.doesNotMatch(page, /ยังไม่มี API สำหรับแนะนำสมาชิก/);
  }
  assert.match(recs, /\/api\/v1\/users\/recommendations\?limit=5/);
  assert.match(recs, /payload\?\.data\?\.users/);
  assert.match(recs, /ยังไม่มีสมาชิกแนะนำในขณะนี้/);
  assert.match(recs, /UniGoFollowing\?\.createButton/);
});

