import { nanoid } from 'nanoid';

/** Next student number in the form NLC26-0001. Must run inside a transaction (locks the max row). */
export async function nextStudentNo(q) {
  const yy = String(new Date().getFullYear()).slice(-2);
  const prefix = `NLC${yy}-`;
  const rows = await q('SELECT student_no FROM students WHERE student_no LIKE ? ORDER BY student_no DESC LIMIT 1 FOR UPDATE', [`${prefix}%`]);
  const last = rows[0] ? Number(rows[0].student_no.split('-')[1]) : 0;
  return `${prefix}${String(last + 1).padStart(4, '0')}`;
}

export async function nextStaffNo(q) {
  const rows = await q("SELECT staff_no FROM lecturers WHERE staff_no LIKE 'NLC-L-%' ORDER BY staff_no DESC LIMIT 1 FOR UPDATE");
  const last = rows[0] ? Number(rows[0].staff_no.split('-')[2]) : 0;
  return `NLC-L-${String(last + 1).padStart(3, '0')}`;
}

export const invoiceNo = () => `INV-${new Date().getFullYear()}-${nanoid(7).toUpperCase().replace(/[-_]/g, 'Q')}`;
export const receiptNo = () => `RCT-${new Date().getFullYear()}-${nanoid(7).toUpperCase().replace(/[-_]/g, 'Q')}`;
export const paymentRef = () => `NLC-PAY-${nanoid(14).toUpperCase().replace(/[-_]/g, 'Z')}`;
