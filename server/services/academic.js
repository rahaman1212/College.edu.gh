import { query, queryOne } from '../lib/db.js';

export async function currentSemester() {
  return (
    (await queryOne('SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.is_current = 1 LIMIT 1')) ||
    (await queryOne('SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id ORDER BY s.starts_on DESC LIMIT 1'))
  );
}

/** Map a 0-100 total to a letter and grade point using the configurable `grades` table. */
export async function gradeFor(total) {
  if (total == null) return { letter: null, point: null };
  const row = await queryOne('SELECT letter, grade_point FROM grades WHERE ? BETWEEN min_score AND max_score ORDER BY min_score DESC LIMIT 1', [total]);
  return row ? { letter: row.letter, point: Number(row.grade_point) } : { letter: null, point: null };
}

/** Credit-weighted GPA across the supplied rows ({grade_point, credit_hours}). */
export function gpaOf(rows) {
  let points = 0;
  let credits = 0;
  for (const r of rows) {
    if (r.grade_point == null) continue;
    points += Number(r.grade_point) * r.credit_hours;
    credits += r.credit_hours;
  }
  return { gpa: credits ? Math.round((points / credits) * 100) / 100 : 0, credits };
}

export async function publishedResults(studentId) {
  return query(
    `SELECT r.id, r.course_id, r.semester_id, r.continuous_score, r.exam_score, r.total_score, r.grade_letter, r.grade_point,
            c.code, c.title, c.credit_hours, c.level, sem.name AS semester, ses.name AS session
       FROM results r JOIN courses c ON c.id = r.course_id JOIN semesters sem ON sem.id = r.semester_id JOIN academic_sessions ses ON ses.id = sem.session_id
      WHERE r.student_id = ? AND r.status = 'published' ORDER BY ses.starts_on, sem.starts_on, c.code`,
    [studentId],
  );
}

export async function setting(key, fallback = null) {
  const row = await queryOne('SELECT setting_value FROM system_settings WHERE setting_key = ?', [key]);
  return row?.setting_value ?? fallback;
}

export async function graduationStatus(student) {
  const results = await publishedResults(student.id);
  const passed = results.filter((r) => r.grade_point != null && r.grade_point >= 1);
  const credits = passed.reduce((n, r) => n + r.credit_hours, 0);
  const { gpa } = gpaOf(results);
  const required = Number(await setting('graduation_credits_required', 120));
  const minGpa = Number(await setting('graduation_min_cgpa', 1.5));
  const outstanding = await queryOne("SELECT COALESCE(SUM(amount - discount),0) - COALESCE((SELECT SUM(p.amount) FROM payments p JOIN invoices i2 ON i2.id = p.invoice_id WHERE i2.student_id = ? AND p.status = 'success'),0) AS balance FROM invoices WHERE student_id = ? AND status <> 'void'", [student.id, student.id]);
  const checks = [
    { label: `Earn at least ${required} credit hours`, met: credits >= required, detail: `${credits} of ${required} earned` },
    { label: `Maintain a CGPA of at least ${minGpa}`, met: gpa >= minGpa && results.length > 0, detail: `Current CGPA ${gpa.toFixed(2)}` },
    { label: 'Clear all outstanding fees', met: Number(outstanding.balance) <= 0, detail: `Outstanding balance GHS ${Number(outstanding.balance).toFixed(2)}` },
  ];
  return { eligible: checks.every((c) => c.met), checks, creditsEarned: credits, creditsRequired: required, cgpa: gpa };
}

export async function financeSummary(studentId) {
  const invoices = await query(
    `SELECT i.*, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id AND p.status = 'success'),0) AS paid
       FROM invoices i WHERE i.student_id = ? AND i.status <> 'void' ORDER BY i.created_at DESC`,
    [studentId],
  );
  const payments = await query(
    `SELECT p.id, p.amount, p.method, p.status, p.reference, p.paid_at, p.created_at, i.invoice_no, r.receipt_no
       FROM payments p JOIN invoices i ON i.id = p.invoice_id LEFT JOIN receipts r ON r.payment_id = p.id
      WHERE i.student_id = ? ORDER BY p.created_at DESC`,
    [studentId],
  );
  const billed = invoices.reduce((n, i) => n + Number(i.amount) - Number(i.discount), 0);
  const paid = invoices.reduce((n, i) => n + Number(i.paid), 0);
  return { invoices, payments, billed, paid, balance: Math.max(0, billed - paid) };
}
