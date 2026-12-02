export const money = (n, cur = 'GHS') =>
  `${cur} ${Number(n || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const fmtDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  d ? new Date(d).toLocaleDateString('en-GB', opts) : '—';

export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const titleCase = (s = '') => String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const STATUS_STYLE = {
  submitted: 'bg-blue-500/15 text-blue-500', under_review: 'bg-amber-500/15 text-amber-500', documents_required: 'bg-orange-500/15 text-orange-500',
  approved: 'bg-emerald-500/15 text-emerald-500', rejected: 'bg-red-500/15 text-red-500', awaiting_payment: 'bg-violet-500/15 text-violet-500', completed: 'bg-teal-500/15 text-teal-500',
  active: 'bg-emerald-500/15 text-emerald-500', suspended: 'bg-red-500/15 text-red-500', pending: 'bg-amber-500/15 text-amber-500', archived: 'bg-slate-500/15 text-slate-400',
  paid: 'bg-emerald-500/15 text-emerald-500', unpaid: 'bg-red-500/15 text-red-500', partial: 'bg-amber-500/15 text-amber-500', void: 'bg-slate-500/15 text-slate-400',
  success: 'bg-emerald-500/15 text-emerald-500', failed: 'bg-red-500/15 text-red-500', refunded: 'bg-slate-500/15 text-slate-400',
  open: 'bg-blue-500/15 text-blue-500', in_progress: 'bg-amber-500/15 text-amber-500', resolved: 'bg-emerald-500/15 text-emerald-500', closed: 'bg-slate-500/15 text-slate-400',
  draft: 'bg-slate-500/15 text-slate-400', published: 'bg-emerald-500/15 text-emerald-500', scheduled: 'bg-violet-500/15 text-violet-500', pending_approval: 'bg-amber-500/15 text-amber-500',
  issued: 'bg-emerald-500/15 text-emerald-500',
};

export const ROLE_LABEL = {
  super_admin: 'Super Admin', administrator: 'Administrator', admissions_officer: 'Admissions Officer', registrar: 'Registrar',
  finance_officer: 'Finance Officer', lecturer: 'Lecturer', student: 'Student', prospective_student: 'Prospective Student',
};

export const STAFF_ROLES = ['super_admin', 'administrator', 'admissions_officer', 'registrar', 'finance_officer'];

/** Where a signed-in user lands after login. */
export function homeFor(user) {
  if (!user) return '/login';
  if (user.roles.some((r) => STAFF_ROLES.includes(r))) return '/admin';
  if (user.roles.includes('lecturer')) return '/lecturer';
  if (user.roles.includes('student')) return '/student';
  return '/track-application';
}

export const assetUrl = (name) => (name ? (name.startsWith('/') || name.startsWith('http') ? name : `/uploads/public/${name}`) : null);
