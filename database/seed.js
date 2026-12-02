// Seeds base data (roles, permissions, grading scale, settings, first Super Admin) and, unless
// `--base-only` is passed, clearly-labelled DEMONSTRATION data. Safe to re-run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../server/lib/config.js';
import { pool, query, queryOne } from '../server/lib/db.js';
import { ROLES, PERMISSIONS, ROLE_PERMISSIONS } from '../server/lib/rbac.js';
import { SETTING_DEFS } from '../server/lib/settings.js';
import { hashPassword, verificationCode } from '../server/lib/security.js';

const baseOnly = process.argv.includes('--base-only');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(root, 'uploads', 'public');
fs.mkdirSync(path.join(PUB, 'thumbs'), { recursive: true });

if (config.isProd && !baseOnly) {
  console.error('Refusing to load demonstration data in production. Run: node database/seed.js --base-only');
  process.exit(1);
}

const log = (m) => console.log(`✓ ${m}`);

// ───── Roles, permissions, matrix ─────
for (const [slug, name] of Object.entries(ROLES)) await query('INSERT INTO roles (slug, name) VALUES (?,?) ON DUPLICATE KEY UPDATE name = VALUES(name)', [slug, name]);
for (const [slug, description] of Object.entries(PERMISSIONS)) await query('INSERT INTO permissions (slug, description) VALUES (?,?) ON DUPLICATE KEY UPDATE description = VALUES(description)', [slug, description]);
const roleCount = (await queryOne('SELECT COUNT(*) AS n FROM role_permissions')).n;
if (!roleCount) {
  for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) {
    for (const p of perms) await query('INSERT IGNORE INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE r.slug = ? AND p.slug = ?', [role, p]);
  }
}
log('roles and permissions');

// ───── Grading scale (editable by Super Admin / Administrator; replace with the official scale) ─────
if (!(await queryOne('SELECT id FROM grades LIMIT 1'))) {
  const scale = [['A', 80, 100, 4.0], ['B+', 75, 79.99, 3.5], ['B', 70, 74.99, 3.0], ['C+', 65, 69.99, 2.5], ['C', 60, 64.99, 2.0], ['D+', 55, 59.99, 1.5], ['D', 50, 54.99, 1.0], ['E', 40, 49.99, 0.5], ['F', 0, 39.99, 0.0]];
  for (const g of scale) await query('INSERT INTO grades (letter, min_score, max_score, grade_point) VALUES (?,?,?,?)', g);
  log('default grading scale (placeholder — replace with the official scale in Admin ▸ Academics)');
}

// ───── Settings defaults ─────
for (const [key, d] of Object.entries(SETTING_DEFS)) {
  await query('INSERT IGNORE INTO system_settings (setting_key, setting_value, is_public) VALUES (?,?,?)', [key, d.value, d.public ? 1 : 0]);
}
log('system settings');

// ───── First Super Admin ─────
async function ensureUser({ fullName, email, password, role, phone = null, verified = true }) {
  let u = await queryOne('SELECT id FROM users WHERE email = ?', [email]);
  if (!u) {
    const r = await query("INSERT INTO users (full_name, email, phone, password_hash, status, email_verified_at) VALUES (?,?,?,?, 'active', ?)", [fullName, email, phone, await hashPassword(password), verified ? new Date() : null]);
    u = { id: r.insertId };
    await query('INSERT IGNORE INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE slug = ?', [u.id, role]);
  }
  return u.id;
}
await ensureUser({ fullName: 'System Administrator', email: config.seedAdmin.email.toLowerCase(), password: config.seedAdmin.password, role: 'super_admin' });
log(`Super Admin: ${config.seedAdmin.email} (change the password after first login)`);

if (baseOnly) { console.log('Base seed complete.'); await pool.end(); process.exit(0); }

// ═════════ DEMONSTRATION DATA — everything below is sample content, not real institutional fact ═════════
const DEMO_PASSWORD = 'Demo!Pass2026';
const palette = { business: ['#123B75', '#3B82F6'], accounting: ['#0B2A55', '#60A5FA'], computing: ['#071A35', '#38BDF8'], healthcare: ['#123B75', '#93C5FD'], campus: ['#071A35', '#2563EB'], default: ['#123B75', '#3B82F6'] };

/** Writes a branded placeholder image so every card renders. Admins replace these with real photographs. */
function placeholder(name, label, [c1, c2], { text = true } = {}) {
  const file = `${name}.svg`;
  const caption = text ? `<g fill="#fff" font-family="Arial,Helvetica,sans-serif" text-anchor="middle"><text x="800" y="470" font-size="68" font-weight="700" fill-opacity=".92">${label}</text><text x="800" y="545" font-size="30" fill-opacity=".7">PLACEHOLDER IMAGE — replace with a real NEW LIFE COLLEGE photograph</text></g>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="1600" height="1000" fill="url(#g)"/><g fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="2"><circle cx="1250" cy="260" r="320"/><circle cx="1250" cy="260" r="210"/><circle cx="300" cy="820" r="260"/></g>${caption}</svg>`;
  fs.writeFileSync(path.join(PUB, file), svg);
  fs.writeFileSync(path.join(PUB, 'thumbs', file), svg);
  return file;
}

// ───── Departments, programmes ─────
const depts = [['Business & Management', 'BUS'], ['Accounting & Finance', 'ACC'], ['Computing & Technology', 'CMP'], ['Health Sciences', 'HLT']];
for (const [name, code] of depts) await query('INSERT INTO departments (name, code) VALUES (?,?) ON DUPLICATE KEY UPDATE name = VALUES(name)', [name, code]);
const deptId = async (code) => (await queryOne('SELECT id FROM departments WHERE code = ?', [code])).id;

const programmes = [
  { slug: 'business', title: 'Business', icon: 'briefcase', dept: 'BUS', pal: 'business', summary: 'Develop the management, marketing and entrepreneurial skills that modern organisations need.', objectives: ['Build a strong foundation in management and marketing principles', 'Develop analytical and decision-making skills', 'Prepare for entrepreneurship and leadership roles'], careers: ['Business manager', 'Marketing officer', 'Entrepreneur', 'Operations coordinator'] },
  { slug: 'accounting', title: 'Accounting', icon: 'calculator', dept: 'ACC', pal: 'accounting', summary: 'Learn financial reporting, auditing and taxation with a practical, professionally oriented approach.', objectives: ['Master financial accounting and reporting', 'Understand auditing, taxation and ethics', 'Use accounting software with confidence'], careers: ['Accountant', 'Auditor', 'Tax consultant', 'Finance officer'] },
  { slug: 'computing', title: 'Computing', icon: 'cpu', dept: 'CMP', pal: 'computing', summary: 'Study programming, systems and data skills for a technology-driven world.', objectives: ['Write and test software in modern languages', 'Understand databases, networks and security', 'Solve problems with computational thinking'], careers: ['Software developer', 'IT support specialist', 'Systems analyst', 'Data technician'] },
  { slug: 'healthcare', title: 'Healthcare', icon: 'heart-pulse', dept: 'HLT', pal: 'healthcare', summary: 'Build the knowledge and compassionate practice needed for careers in health and community care.', objectives: ['Understand human health and disease fundamentals', 'Practise patient-centred, ethical care', 'Develop communication and teamwork skills'], careers: ['Community health worker', 'Health records officer', 'Care assistant', 'Public health assistant'] },
];
for (const [i, p] of programmes.entries()) {
  const img = placeholder(`programme-${p.slug}`, p.title, palette[p.pal]);
  await query(
    `INSERT INTO programmes (department_id, slug, title, icon, summary, overview, objectives, entry_requirements, duration, study_options, assessment_methods, career_opportunities, faqs, image_path, status, sort_order)
     VALUES (?,?,?,?,?,?,?,?,NULL,?,?,?,?,?, 'published', ?) ON DUPLICATE KEY UPDATE title = VALUES(title)`,
    [await deptId(p.dept), p.slug, p.title, p.icon, p.summary,
      `DEMONSTRATION CONTENT — replace with the official ${p.title} programme description. ${p.summary}`,
      JSON.stringify(p.objectives),
      JSON.stringify(['Entry requirements to be confirmed by the Admissions Office (demonstration placeholder).']),
      JSON.stringify(['Regular', 'Weekend', 'Evening', 'Online']),
      JSON.stringify(['Coursework and assignments', 'Quizzes', 'End-of-semester examinations']),
      JSON.stringify(p.careers),
      JSON.stringify([{ q: 'How long is the programme?', a: 'Duration to be confirmed by the college.' }, { q: 'Can I study part-time?', a: 'Study options are configured by the college — contact admissions for current availability.' }]),
      img, i],
  );
}
log('4 programmes (demonstration descriptions; durations left blank until verified)');

// ───── Sessions, semesters ─────
const y = new Date().getFullYear();
await query('INSERT INTO academic_sessions (name, starts_on, ends_on, is_current) VALUES (?,?,?,1) ON DUPLICATE KEY UPDATE is_current = 1', [`${y}/${y + 1}`, `${y}-09-01`, `${y + 1}-07-31`]);
const sessionId = (await queryOne('SELECT id FROM academic_sessions WHERE name = ?', [`${y}/${y + 1}`])).id;
await query('INSERT IGNORE INTO semesters (session_id, name, starts_on, ends_on, is_current) VALUES (?,?,?,?,1)', [sessionId, 'Semester 1', `${y}-09-01`, `${y + 1}-01-31`]);
await query('INSERT IGNORE INTO semesters (session_id, name, starts_on, ends_on, is_current) VALUES (?,?,?,?,0)', [sessionId, 'Semester 2', `${y + 1}-02-15`, `${y + 1}-07-31`]);
const semId = (await queryOne("SELECT id FROM semesters WHERE session_id = ? AND name = 'Semester 1'", [sessionId])).id;
log('academic session and semesters (demo dates)');

// ───── Demo accounts ─────
const demoUsers = [
  ['Demo Administrator', 'administrator@demo.nlc.test', 'administrator'],
  ['Demo Admissions Officer', 'admissions@demo.nlc.test', 'admissions_officer'],
  ['Demo Registrar', 'registrar@demo.nlc.test', 'registrar'],
  ['Demo Finance Officer', 'finance@demo.nlc.test', 'finance_officer'],
  ['Demo Lecturer', 'lecturer@demo.nlc.test', 'lecturer'],
  ['Demo Student', 'student@demo.nlc.test', 'student'],
  ['Demo Applicant', 'applicant@demo.nlc.test', 'prospective_student'],
];
const ids = {};
for (const [fullName, email, role] of demoUsers) ids[role] = await ensureUser({ fullName, email, password: DEMO_PASSWORD, role, phone: '0000000000' });

// staff profiles + lecturer + student
await query('INSERT IGNORE INTO staff_profiles (user_id, job_title) VALUES (?,?)', [ids.administrator, 'Demo Administrator']);
if (!(await queryOne('SELECT id FROM lecturers WHERE user_id = ?', [ids.lecturer]))) await query('INSERT INTO lecturers (user_id, staff_no, department_id, qualifications) VALUES (?,?,?,?)', [ids.lecturer, 'NLC-L-001', await deptId('CMP'), 'Demonstration qualification (placeholder)']);
const lecturerId = (await queryOne('SELECT id FROM lecturers WHERE user_id = ?', [ids.lecturer])).id;
const compId = (await queryOne("SELECT id FROM programmes WHERE slug = 'computing'")).id;
if (!(await queryOne('SELECT id FROM students WHERE user_id = ?', [ids.student]))) await query('INSERT INTO students (user_id, student_no, programme_id, level, session_id, registration_status) VALUES (?,?,?,100,?,?)', [ids.student, `NLC${String(y).slice(-2)}-0001`, compId, sessionId, 'registered']);
const studentId = (await queryOne('SELECT id FROM students WHERE user_id = ?', [ids.student])).id;

// ───── Courses (demo structure) ─────
const courseSets = { business: [['BUS101', 'Introduction to Business'], ['BUS102', 'Principles of Management'], ['BUS103', 'Business Communication']], accounting: [['ACC101', 'Financial Accounting I'], ['ACC102', 'Business Mathematics'], ['ACC103', 'Principles of Economics']], computing: [['CMP101', 'Introduction to Programming'], ['CMP102', 'Computer Systems'], ['CMP103', 'Web Fundamentals']], healthcare: [['HLT101', 'Anatomy & Physiology I'], ['HLT102', 'Introduction to Public Health'], ['HLT103', 'Health Communication']] };
for (const [slug, list] of Object.entries(courseSets)) {
  const pid = (await queryOne('SELECT id FROM programmes WHERE slug = ?', [slug])).id;
  for (const [code, title] of list) await query('INSERT IGNORE INTO courses (programme_id, lecturer_id, code, title, description, credit_hours, level, semester_no) VALUES (?,?,?,?,?,3,100,1)', [pid, slug === 'computing' ? lecturerId : null, code, title, 'Demonstration course description — replace with the official course outline.']);
}
const cmpCourses = await query("SELECT id, code FROM courses WHERE code LIKE 'CMP%' ORDER BY code");
for (const c of cmpCourses) await query("INSERT IGNORE INTO course_registrations (student_id, course_id, semester_id, status) VALUES (?,?,?, 'registered')", [studentId, c.id, semId]);

// Learning content for the demo lecturer's first course
const c1 = cmpCourses[0].id;
if (!(await queryOne('SELECT id FROM learning_materials WHERE course_id = ?', [c1]))) {
  await query("INSERT INTO learning_materials (course_id, uploaded_by, title, kind, external_url, module_name) VALUES (?,?,?,'link',?,?)", [c1, ids.lecturer, 'Demo reading list (sample link)', 'https://developer.mozilla.org/en-US/docs/Learn', 'Module 1']);
  await query('INSERT INTO assignments (course_id, created_by, title, instructions, max_score, due_at) VALUES (?,?,?,?,?,DATE_ADD(NOW(), INTERVAL 14 DAY))', [c1, ids.lecturer, 'Demo Assignment 1', 'Sample assignment — write a short program that prints the numbers 1 to 10.', 20]);
  const q = await query('INSERT INTO quizzes (course_id, title, time_limit_minutes, is_published) VALUES (?,?,?,1)', [c1, 'Demo Quiz — Programming Basics', 10]);
  await query('INSERT INTO quiz_questions (quiz_id, prompt, options, correct_index, points) VALUES (?,?,?,?,1)', [q.insertId, 'Which of these is a programming language?', JSON.stringify(['JavaScript', 'HTML table', 'Wi-Fi', 'Monitor']), 0]);
  await query('INSERT INTO quiz_questions (quiz_id, prompt, options, correct_index, points) VALUES (?,?,?,?,1)', [q.insertId, 'What does a variable do?', JSON.stringify(['Stores a value', 'Prints paper', 'Cools the CPU', 'Draws a logo']), 0]);
}

// ───── Fees (demo amounts — NOT real tuition) ─────
if (!(await queryOne('SELECT id FROM fee_structures LIMIT 1'))) {
  for (const slug of Object.keys(courseSets)) {
    const pid = (await queryOne('SELECT id FROM programmes WHERE slug = ?', [slug])).id;
    await query('INSERT INTO fee_structures (programme_id, session_id, name, amount, level, semester_no, is_demo) VALUES (?,?,?,?,100,1,1)', [pid, sessionId, 'Demo tuition — Level 100, Semester 1', 1000.0]);
  }
  const fee = await queryOne('SELECT id FROM fee_structures WHERE programme_id = ?', [compId]);
  await query("INSERT INTO invoices (invoice_no, student_id, fee_structure_id, description, amount, due_date) VALUES ('INV-DEMO-0001', ?, ?, 'Demo tuition — Level 100, Semester 1', 1000.00, DATE_ADD(CURDATE(), INTERVAL 30 DAY))", [studentId, fee.id]);
}

// ───── Gallery categories + placeholder images ─────
const cats = [['campus-buildings', 'Campus Buildings'], ['classrooms', 'Classrooms'], ['computer-laboratory', 'Computer Laboratory'], ['library', 'Library'], ['administrative-offices', 'Administrative Offices'], ['students', 'Students'], ['lecturers', 'Lecturers'], ['academic-events', 'Academic Events'], ['graduation', 'Graduation'], ['student-activities', 'Student Activities'], ['sports', 'Sports'], ['campus-life', 'Campus Life']];
for (const [i, [slug, name]] of cats.entries()) await query('INSERT INTO gallery_categories (slug, name, sort_order) VALUES (?,?,?) ON DUPLICATE KEY UPDATE name = VALUES(name)', [slug, name, i]);
if (!(await queryOne('SELECT id FROM gallery_images LIMIT 1'))) {
  for (const [i, [slug, name]] of cats.entries()) {
    const f = placeholder(`gallery-${slug}`, name, palette.default);
    const cid = (await queryOne('SELECT id FROM gallery_categories WHERE slug = ?', [slug])).id;
    await query('INSERT INTO gallery_images (category_id, kind, file_path, thumb_path, caption, is_featured, is_placeholder, sort_order) VALUES (?,?,?,?,?,?,1,?)', [cid, 'image', f, `thumbs/${f}`, `${name} — placeholder (upload a real photo)`, i < 6 ? 1 : 0, i]);
  }
}
const hero = placeholder('hero-campus', '', palette.campus, { text: false }); // no baked-in text: the headline sits on top
const welcome = placeholder('welcome-campus', 'Our Campus', palette.business);
await query("UPDATE system_settings SET setting_value = ? WHERE setting_key = 'hero_media_path' AND (setting_value IS NULL OR setting_value = '')", [hero]);
await query("UPDATE system_settings SET setting_value = ? WHERE setting_key = 'welcome_image_path' AND (setting_value IS NULL OR setting_value = '')", [welcome]);

// ───── News, events, announcements, testimonials (all sample) ─────
if (!(await queryOne('SELECT id FROM news_articles LIMIT 1'))) {
  const news = [
    ['Admissions guidance — sample article', 'Admission announcements', 'Sample article showing how admission announcements appear. Replace this with real news from the Admissions Office.'],
    ['Orientation week — sample article', 'Events', 'Sample article about orientation. Edit or delete it in Admin ▸ Website ▸ News.'],
    ['Academic calendar update — sample article', 'Academic Updates', 'Sample academic update. Real dates should be entered by the registrar.'],
    ['Student clubs — sample article', 'Student Activities', 'Sample student activity story. Upload a real photograph to replace the placeholder.'],
  ];
  for (const [i, [title, category, body]] of news.entries()) {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    await query("INSERT INTO news_articles (slug, title, excerpt, body, category, image_path, is_featured, status, publish_at, author_id) VALUES (?,?,?,?,?,?,?, 'published', NOW(), ?)", [slug, title, body.slice(0, 140), `${body}\n\nThis is DEMONSTRATION CONTENT.`, category, placeholder(`news-${i + 1}`, category, palette.default), i === 0 ? 1 : 0, ids.administrator]);
  }
}
if (!(await queryOne('SELECT id FROM events LIMIT 1'))) {
  const ev = [['Orientation (sample event)', 'event', 14, 'Main Hall (placeholder)'], ['Careers workshop (sample event)', 'event', 30, 'Seminar Room (placeholder)'], ['Mid-semester examinations (sample)', 'exam', 45, 'Examination Hall (placeholder)']];
  for (const [title, cat, days, loc] of ev) await query("INSERT INTO events (slug, title, category, description, location, starts_at, status) VALUES (?,?,?,?,?,DATE_ADD(NOW(), INTERVAL ? DAY), 'published')", [title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''), title, cat, 'Demonstration event — replace with a real calendar entry.', loc, days]);
}
if (!(await queryOne('SELECT id FROM announcements LIMIT 1'))) {
  await query("INSERT INTO announcements (author_id, title, body, audience, published_at) VALUES (?,?,?,?,NOW())", [ids.administrator, 'Welcome to the new platform (sample)', 'Demonstration announcement for students.', 'students']);
  await query("INSERT INTO announcements (author_id, title, body, audience, published_at) VALUES (?,?,?,?,NOW())", [ids.administrator, 'Applications guidance (sample)', 'Demonstration public announcement.', 'public']);
}
if (!(await queryOne('SELECT id FROM testimonials LIMIT 1'))) {
  for (const [n, p] of [['Sample Student A', 'Business'], ['Sample Student B', 'Computing'], ['Sample Student C', 'Healthcare']]) await query('INSERT INTO testimonials (name, programme, quote, is_sample, is_approved) VALUES (?,?,?,1,1)', [n, p, 'SAMPLE TESTIMONIAL — replace with a real, approved student testimonial.']);
}

// ───── Page content (placeholders — editable in CMS) ─────
const pages = {
  welcome: { title: 'Welcome to New Life College', body: 'Placeholder introduction. Replace this text in Admin ▸ Website ▸ Pages with the official college overview.' },
  history: { title: 'College History', body: 'Official college history has not been supplied yet. Edit this page in Admin ▸ Website ▸ Pages.' },
  mission: { title: 'Mission', body: 'Official mission statement to be supplied.' },
  vision: { title: 'Vision', body: 'Official vision statement to be supplied.' },
  values: { title: 'Core Values', body: 'Official core values to be supplied.' },
  council: { title: 'Governing Council', body: 'Council membership to be supplied. No names have been invented.' },
  affiliations: { title: 'Affiliations and Partners', body: 'Verified affiliations, accreditation and partners to be supplied by the college.' },
  philosophy: { title: 'Academic Philosophy', body: 'Official academic philosophy to be supplied.' },
  goals: { title: 'Institutional Goals', body: 'Official institutional goals to be supplied.' },
  entry_requirements: { title: 'Entry Requirements', body: 'General and programme-specific entry requirements to be confirmed by the Admissions Office.' },
  application_process: { title: 'Application Process', body: '1. Create an account and verify your email.\n2. Complete the online application and upload your documents.\n3. Track your application status.\n4. Receive your admission letter if approved.' },
  fees: { title: 'Tuition and Fees', body: 'Official fees to be confirmed by the college. Any amounts shown in the system during development are demonstration values.' },
  important_dates: { title: 'Important Dates', body: 'Dates to be confirmed by the college.' },
  faqs: { title: 'Frequently Asked Questions', body: 'Add real FAQs in the CMS.' },
  privacy: { title: 'Privacy Policy', body: 'Template notice — have this reviewed by a qualified professional before launch. NEW LIFE COLLEGE processes personal data (student records, applications, contact details) to deliver admissions, teaching and administration, in line with the Data Protection Act, 2012 (Act 843). Contact the college to access or correct your data.' },
  terms: { title: 'Terms and Conditions', body: 'Template terms — have these reviewed by a qualified professional before launch.' },
};
pages.get_involved = { title: 'Get Involved', body: 'Placeholder — the college will describe its partnership, volunteering and support opportunities here.' };
for (const [key, p] of Object.entries(pages)) await query('INSERT IGNORE INTO page_content (page_key, title, content, is_placeholder) VALUES (?,?,?,1)', [key, p.title, JSON.stringify({ body: p.body })]);

// ───── Library, careers, survey (demo) ─────
if (!(await queryOne('SELECT id FROM library_items LIMIT 1'))) {
  await query("INSERT INTO library_items (kind, title, author, year, abstract, external_url) VALUES ('ebook','Sample e-book (demonstration)','Demo Author',2024,'Demonstration library record.','https://www.gutenberg.org/'), ('research','Sample research paper (demonstration)','Demo Researcher',2025,'Demonstration research repository entry.',NULL)");
  await query("INSERT INTO career_opportunities (kind, title, organisation, location, description) VALUES ('internship','Sample internship (demonstration)','Demo Organisation','Accra','Placeholder listing.')");
  await query("INSERT INTO surveys (title, description, questions) VALUES (?,?,?)", ['Course feedback (sample)', 'Demonstration survey.', JSON.stringify([{ id: 'q1', type: 'rating', prompt: 'How would you rate the teaching?' }, { id: 'q2', type: 'text', prompt: 'Any suggestions?' }])]);
}

console.log(`\nDemonstration data loaded. Demo accounts use password: ${DEMO_PASSWORD}`);
console.log('Demo accounts: administrator@, admissions@, registrar@, finance@, lecturer@, student@, applicant@ demo.nlc.test');
await pool.end();
