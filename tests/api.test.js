// Integration tests against the embedded SQLite database seeded with demonstration data.
// Run on a SEPARATE database file:  DB_FILE=database/data/new_life_college_test.sqlite npm run db:setup && npm test
import crypto from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

process.env.DB_FILE ||= 'database/data/new_life_college_test.sqlite';
process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';
const { createApp } = await import('../server/index.js');
const { query } = await import('../server/lib/db.js');

const app = createApp();
const H = { 'x-requested-with': 'nlc-web', origin: 'http://localhost:5173' };
const PASS = 'Demo!Pass2026';

async function login(identifier, password = PASS) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').set(H).send({ identifier, password });
  return { agent, res };
}
const as = (agent, method, url) => agent[method](url).set(H);

let student; let lecturer; let admin;
beforeAll(async () => {
  student = (await login('student@demo.nlc.test')).agent;
  lecturer = (await login('lecturer@demo.nlc.test')).agent;
  admin = (await login('admin@example.com', process.env.SEED_ADMIN_PASSWORD || 'ChangeMe!2026')).agent;
});

describe('authentication & CSRF', () => {
  it('rejects state-changing requests without the CSRF header', async () => {
    const res = await request(app).post('/api/auth/login').send({ identifier: 'x', password: 'y' });
    expect(res.status).toBe(403);
  });
  it('does not reveal whether an account exists', async () => {
    const a = await request(app).post('/api/auth/login').set(H).send({ identifier: 'nobody@demo.nlc.test', password: 'Wrong!Pass123' });
    const b = await request(app).post('/api/auth/login').set(H).send({ identifier: 'student@demo.nlc.test', password: 'Wrong!Pass123' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
  it('sets an HttpOnly session cookie and never returns the password hash', async () => {
    const { res } = await login('student@demo.nlc.test');
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie'].join(';')).toMatch(/HttpOnly/i);
    expect(JSON.stringify(res.body)).not.toMatch(/password|argon2/i);
  });
  it('requires authentication for portal APIs', async () => {
    expect((await request(app).get('/api/student/dashboard')).status).toBe(401);
  });
});

describe('role-based access control (server side)', () => {
  it('blocks a student from admin APIs', async () => {
    for (const url of ['/api/admin/users', '/api/admin/audit', '/api/admin/finance/summary', '/api/admin/settings']) {
      expect([401, 403]).toContain((await as(student, 'get', url)).status);
    }
  });
  it('blocks a student from lecturer APIs and a lecturer from student APIs', async () => {
    expect((await as(student, 'get', '/api/lecturer/dashboard')).status).toBe(403);
    expect((await as(lecturer, 'get', '/api/student/dashboard')).status).toBe(403);
  });
  it('lets the Super Admin reach admin APIs', async () => {
    expect((await as(admin, 'get', '/api/admin/dashboard')).status).toBe(200);
  });
  it('ignores a role supplied at self-registration', async () => {
    const email = `t${Date.now()}@demo.nlc.test`;
    const res = await request(app).post('/api/auth/register').set(H).send({ fullName: 'Role Tester', email, phone: '0240000000', password: 'Str0ng!Passw0rd', confirmPassword: 'Str0ng!Passw0rd', acceptTerms: true, role: 'super_admin', roles: ['super_admin'] });
    expect([200, 201, 422]).toContain(res.status);
    const roles = await query('SELECT r.slug FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE u.email = ?', [email]);
    expect(roles.every((r) => !['super_admin', 'administrator'].includes(r.slug))).toBe(true);
  });
  it('only a Super Admin can grant privileged roles', async () => {
    const reg = (await login('registrar@demo.nlc.test')).agent;
    const res = await as(reg, 'post', '/api/admin/users').send({ fullName: 'Sneaky Admin', email: `s${Date.now()}@demo.nlc.test`, roles: ['administrator'] });
    expect([403, 401]).toContain(res.status);
  });
});

describe('payments', () => {
  it('rejects webhooks with a missing or invalid signature', async () => {
    const body = JSON.stringify({ event: 'charge.success', data: { reference: 'X', amount: 100000 } });
    const none = await request(app).post('/api/payments/webhook').set('content-type', 'application/json').send(body);
    expect(none.status).toBe(401);
    const bad = await request(app).post('/api/payments/webhook').set('content-type', 'application/json').set('x-paystack-signature', crypto.createHmac('sha512', 'wrong').update(body).digest('hex')).send(body);
    expect(bad.status).toBe(401);
  });
  it('credits an invoice exactly once even if finalised twice, and issues one receipt', async () => {
    const fin = await as(student, 'get', '/api/student/finance');
    const inv = fin.body.data.invoices.find((i) => ['unpaid', 'partial'].includes(i.status));
    expect(inv).toBeTruthy();
    const before = Number(fin.body.data.paid);
    const init = await as(student, 'post', '/api/payments/initiate').send({ invoiceId: inv.id, method: 'mobile_money', amount: 10 });
    expect([200, 201]).toContain(init.status);
    const ref = init.body.data.reference;
    expect(init.body.data.simulatorAvailable).toBe(true);
    // A client-side "success" never credits anything on its own.
    expect(Number((await as(student, 'get', '/api/student/finance')).body.data.paid)).toBe(before);
    expect((await as(student, 'post', `/api/payments/dev-simulate/${ref}`)).status).toBe(200);
    await as(student, 'post', `/api/payments/dev-simulate/${ref}`); // replay
    expect(Number((await as(student, 'get', '/api/student/finance')).body.data.paid)).toBe(before + 10);
    const receipts = await query('SELECT r.id FROM receipts r JOIN payments p ON p.id = r.payment_id WHERE p.reference = ?', [ref]);
    expect(receipts).toHaveLength(1);
  });
  it('does not allow paying someone else’s invoice', async () => {
    const res = await as(student, 'post', '/api/payments/initiate').send({ invoiceId: 999999, method: 'card' });
    expect(res.status).toBe(404);
  });
});

describe('results workflow', () => {
  it('keeps marks hidden until approved, then publishes them', async () => {
    const dash = await as(lecturer, 'get', '/api/lecturer/dashboard');
    const course = dash.body.data.courses[0];
    const rows = (await as(lecturer, 'get', `/api/lecturer/courses/${course.id}/results`)).body.data.rows;
    const target = rows[0];
    await query('DELETE FROM results WHERE course_id = ? AND student_id = ?', [course.id, target.student_id]); // keep the test re-runnable
    const submit = await as(lecturer, 'post', `/api/lecturer/courses/${course.id}/results`).send({ submit: true, marks: [{ studentId: target.student_id, continuous: 30, exam: 45 }] });
    expect(submit.status).toBe(200);

    const hidden = (await as(student, 'get', '/api/student/results')).body.data;
    expect(hidden.terms.flatMap((t) => t.results).some((r) => r.code === course.code && Number(r.total_score) === 75)).toBe(false);

    // A lecturer cannot approve their own marks.
    expect([401, 403]).toContain((await as(lecturer, 'post', `/api/admin/results/course/${course.id}/decision`).send({ action: 'publish' })).status);

    const pub = await as(admin, 'post', `/api/admin/results/course/${course.id}/decision`).send({ action: 'publish' });
    expect(pub.status).toBe(200);
    const shown = (await as(student, 'get', '/api/student/results')).body.data;
    expect(Number(shown.terms.flatMap((t) => t.results).find((r) => r.code === course.code)?.total_score)).toBe(75);

    // Published marks are locked.
    await as(lecturer, 'post', `/api/lecturer/courses/${course.id}/results`).send({ submit: false, marks: [{ studentId: target.student_id, continuous: 1, exam: 1 }] });
    const after = (await as(student, 'get', '/api/student/results')).body.data;
    expect(Number(after.terms.flatMap((t) => t.results).find((r) => r.code === course.code)?.total_score)).toBe(75);
  });
});

describe('uploads & public data', () => {
  it('rejects a non-image disguised as an image', async () => {
    const res = await as(admin, 'post', '/api/admin/upload?kind=image').attach('file', Buffer.from('<?php echo 1;'), { filename: 'evil.png', contentType: 'image/png' });
    expect([400, 415, 422]).toContain(res.status);
  });
  it('serves public settings without secrets', async () => {
    const res = await request(app).get('/api/public/settings');
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/secret|password|smtp/i);
  });
  it('does not serve private uploads statically', async () => {
    expect((await request(app).get('/uploads/private/anything.pdf')).status).toBe(404);
  });
});
