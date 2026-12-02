import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { config } from '../lib/config.js';
import { requireAuth, requireRole, requirePermission } from '../middleware/auth.js';
import { paymentRef } from '../services/ids.js';
import { audit } from '../services/audit.js';
import { initializePaystack, verifyPaystack, validSignature, finalizePayment, markFailed, paystackConfigured } from '../services/payments.js';

const router = Router();

// ───────── Webhook (signature-authenticated; mounted with a raw body parser in index.js) ─────────
export const webhookHandler = wrap(async (req, res) => {
  const raw = req.body; // Buffer
  if (!validSignature(raw, req.get('x-paystack-signature'))) return res.status(401).json({ ok: false });
  const event = JSON.parse(raw.toString('utf8'));
  const data = event.data || {};
  const reference = data.reference;
  if (!reference) return res.sendStatus(200);

  if (event.event === 'charge.success') {
    // Never trust the webhook body alone: confirm with the provider before crediting.
    const verified = await verifyPaystack(reference);
    if (verified.status === 'success' && verified.currency === 'GHS') {
      await finalizePayment(reference, { provider: 'paystack', eventId: String(data.id ?? verified.id), eventType: event.event, payload: { id: verified.id, channel: verified.channel }, paidAmount: verified.amount / 100 }).catch((e) => {
        if (e.status !== 404) throw e;
      });
    }
  } else if (event.event === 'charge.failed') {
    await markFailed(reference, 'paystack', data);
  }
  res.sendStatus(200); // acknowledge quickly so the provider does not retry
});

// ───────── Student-initiated payments ─────────
router.use(requireAuth, requireRole('student'));

router.get('/config', (_req, res) => ok(res, { provider: paystackConfigured() ? 'paystack' : null, testMode: !config.isProd, simulatorAvailable: !config.isProd && !paystackConfigured(), methods: ['mobile_money', 'card', 'bank_transfer'] }));

router.post('/initiate', wrap(async (req, res) => {
  const d = parse(z.object({ invoiceId: z.number().int().positive(), method: z.enum(['mobile_money', 'card', 'bank_transfer']), amount: z.number().positive().optional() }), req.body);
  const student = await queryOne('SELECT id FROM students WHERE user_id = ?', [req.user.id]);
  const inv = await queryOne("SELECT i.*, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id AND p.status = 'success'),0) AS paid FROM invoices i WHERE i.id = ? AND i.student_id = ? AND i.status IN ('unpaid','partial')", [d.invoiceId, student?.id ?? 0]);
  if (!inv) throw new AppError(404, 'Invoice not found or already settled.');
  const balance = Number(inv.amount) - Number(inv.discount) - Number(inv.paid);
  const amount = Math.min(d.amount ?? balance, balance);
  if (amount <= 0) throw new AppError(409, 'This invoice has no balance.');

  const reference = paymentRef();
  const dbMethod = d.method === 'bank_transfer' ? 'bank_transfer' : d.method === 'mobile_money' ? 'mobile_money' : 'card';
  await query("INSERT INTO payments (invoice_id, amount, method, status, reference) VALUES (?,?,?, 'pending', ?)", [inv.id, amount, dbMethod, reference]);
  await audit(req, 'payment.initiate', 'payment', reference, { amount });

  if (d.method === 'bank_transfer') {
    return ok(res, { reference, mode: 'bank_transfer', message: 'Pay by bank transfer, then send the proof to the finance office quoting this reference. Your payment is confirmed once finance verifies it.' }, 201);
  }
  if (!paystackConfigured()) {
    return ok(res, { reference, mode: 'unconfigured', simulatorAvailable: !config.isProd, message: 'Online payments are not configured yet. Add Paystack keys to enable hosted checkout.' }, 201);
  }
  const channels = d.method === 'mobile_money' ? ['mobile_money'] : ['card'];
  const init = await initializePaystack({ email: req.user.email, amount, reference, callbackUrl: `${config.clientUrl}/student/finance/callback`, channels });
  ok(res, { reference, mode: 'paystack', authorizationUrl: init.authorization_url }, 201);
}));

// The browser callback only asks the server to verify with the provider — the redirect itself proves nothing.
router.get('/verify/:reference', wrap(async (req, res) => {
  const p = await queryOne('SELECT p.reference, p.status, p.invoice_id FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN students s ON s.id = i.student_id WHERE p.reference = ? AND s.user_id = ?', [req.params.reference, req.user.id]);
  if (!p) throw new AppError(404, 'Payment not found.');
  if (p.status === 'success') return ok(res, { status: 'success' });
  if (!paystackConfigured()) return ok(res, { status: p.status });
  const verified = await verifyPaystack(p.reference);
  if (verified.status === 'success' && verified.currency === 'GHS') {
    await finalizePayment(p.reference, { provider: 'paystack', eventId: `verify-${verified.id}`, eventType: 'verify', payload: { id: verified.id }, paidAmount: verified.amount / 100 });
    return ok(res, { status: 'success' });
  }
  if (['failed', 'abandoned'].includes(verified.status)) await markFailed(p.reference, 'paystack', verified);
  ok(res, { status: verified.status === 'success' ? 'success' : p.status });
}));

// Development-only simulator: exercises receipt/invoice logic without a provider. Disabled in production
// and whenever real Paystack keys are configured.
router.post('/dev-simulate/:reference', wrap(async (req, res) => {
  if (config.isProd || paystackConfigured()) throw new AppError(404, 'Not available.');
  const p = await queryOne("SELECT p.reference FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN students s ON s.id = i.student_id WHERE p.reference = ? AND s.user_id = ? AND p.status = 'pending'", [req.params.reference, req.user.id]);
  if (!p) throw new AppError(404, 'Pending payment not found.');
  await finalizePayment(p.reference, { provider: 'dev-simulator', eventId: `sim-${p.reference}`, eventType: 'simulated' });
  ok(res, { status: 'success', message: 'Simulated payment recorded (development only — not a real transaction).' });
}));

export default router;
