import crypto from 'node:crypto';
import { query, queryOne, transaction } from '../lib/db.js';
import { config } from '../lib/config.js';
import { AppError } from '../lib/http.js';
import { receiptNo } from './ids.js';
import { verificationCode } from '../lib/security.js';
import { notify } from './notify.js';

const PAYSTACK = 'https://api.paystack.co';
export const paystackConfigured = () => !!config.paystack.secret;

async function paystack(path, init = {}) {
  const res = await fetch(`${PAYSTACK}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${config.paystack.secret}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === false) throw new AppError(502, json.message || 'The payment provider could not process this request.');
  return json.data;
}

/** Start a hosted Paystack checkout. Amounts are sent in pesewas (GHS × 100). */
export async function initializePaystack({ email, amount, reference, callbackUrl, channels }) {
  return paystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({ email, amount: Math.round(Number(amount) * 100), currency: 'GHS', reference, callback_url: callbackUrl, ...(channels ? { channels } : {}) }),
  });
}

export const verifyPaystack = (reference) => paystack(`/transaction/verify/${encodeURIComponent(reference)}`);

/** Constant-time check of the x-paystack-signature header (HMAC-SHA512 of the raw body). */
export function validSignature(rawBody, signature) {
  if (!config.paystack.secret || !signature) return false;
  const expected = crypto.createHmac('sha512', config.paystack.secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Mark a payment successful. Idempotent and race-safe: the row is locked, and a payment
 * that is already successful is returned untouched, so duplicate webhooks never double-credit.
 * `confirmed` must come from a verified provider response or a staff action — never from a browser redirect.
 */
export async function finalizePayment(reference, { provider, eventId = null, eventType = 'charge.success', payload = null, paidAmount = null, verifiedBy = null }) {
  const result = await transaction(async (q) => {
    const [payment] = await q('SELECT * FROM payments WHERE reference = ? FOR UPDATE', [reference]);
    if (!payment) throw new AppError(404, 'Unknown payment reference.');

    if (eventId) {
      const dup = await q('SELECT id FROM payment_transactions WHERE provider = ? AND provider_event_id = ?', [provider, eventId]);
      if (dup.length) return { payment, already: true };
    }
    if (payment.status === 'success') return { payment, already: true };

    if (paidAmount != null && Math.abs(Number(paidAmount) - Number(payment.amount)) > 0.009) {
      await q('INSERT INTO payment_transactions (payment_id, provider, provider_event_id, event_type, payload) VALUES (?,?,?,?,?)', [payment.id, provider, eventId, 'amount_mismatch', JSON.stringify(payload)]);
      await q("UPDATE payments SET status = 'failed' WHERE id = ?", [payment.id]);
      throw new AppError(409, 'Paid amount does not match the invoice. The payment has been flagged for review.');
    }

    await q("UPDATE payments SET status = 'success', paid_at = NOW(), verified_by = ? WHERE id = ?", [verifiedBy, payment.id]);
    await q('INSERT INTO payment_transactions (payment_id, provider, provider_event_id, event_type, payload) VALUES (?,?,?,?,?)', [payment.id, provider, eventId, eventType, payload ? JSON.stringify(payload) : null]);

    const [inv] = await q('SELECT * FROM invoices WHERE id = ? FOR UPDATE', [payment.invoice_id]);
    const [{ paid }] = await q("SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE invoice_id = ? AND status = 'success'", [inv.id]);
    const due = Number(inv.amount) - Number(inv.discount);
    await q('UPDATE invoices SET status = ? WHERE id = ?', [Number(paid) >= due - 0.009 ? 'paid' : 'partial', inv.id]);

    const existing = await q('SELECT id FROM receipts WHERE payment_id = ?', [payment.id]);
    if (!existing.length) await q('INSERT INTO receipts (receipt_no, payment_id, verification_code) VALUES (?,?,?)', [receiptNo(), payment.id, verificationCode()]);
    return { payment, invoice: inv, already: false };
  });

  if (!result.already && result.invoice?.student_id) {
    const s = await queryOne('SELECT user_id FROM students WHERE id = ?', [result.invoice.student_id]);
    if (s) await notify(s.user_id, { type: 'payment', title: 'Payment received', body: `GHS ${Number(result.payment.amount).toFixed(2)} for ${result.invoice.description}.`, link: '/student/finance' });
  }
  return result;
}

export async function markFailed(reference, provider, payload) {
  await query("UPDATE payments SET status = 'failed' WHERE reference = ? AND status = 'pending'", [reference]);
}
