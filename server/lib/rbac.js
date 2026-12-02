// Single source of truth for roles and permissions.
// The seeder writes this to the database; middleware enforces it on every request.

export const ROLES = {
  super_admin: 'Super Admin',
  administrator: 'Administrator',
  admissions_officer: 'Admissions Officer',
  registrar: 'Registrar',
  finance_officer: 'Finance Officer',
  lecturer: 'Lecturer',
  student: 'Student',
  prospective_student: 'Prospective Student',
};

// Roles that may be chosen at public registration. Privileged roles are never self-assignable.
export const SELF_REGISTER_ROLES = ['prospective_student', 'student'];

export const PERMISSIONS = {
  'users.manage': 'Create, edit, suspend and assign roles to users',
  'roles.manage': 'Manage roles and permissions',
  'settings.manage': 'Edit system settings and branding',
  'audit.view': 'View audit logs',
  'cms.manage': 'Manage website content, news, events, gallery, testimonials',
  'programmes.manage': 'Manage programmes, departments, courses, sessions',
  'applications.view': 'View admissions applications',
  'applications.review': 'Approve, reject and comment on applications',
  'students.view': 'View student records',
  'students.manage': 'Create and edit student records',
  'staff.manage': 'Manage staff and lecturers',
  'results.record': 'Record marks for owned courses',
  'results.approve': 'Approve and publish official results',
  'finance.view': 'View invoices and payments',
  'finance.manage': 'Manage fees, invoices, payment verification',
  'documents.issue': 'Issue letters, certificates and ID cards',
  'support.manage': 'Respond to support tickets',
  'reports.view': 'View reports and analytics',
  'courses.teach': 'Manage content for assigned courses',
};

const all = Object.keys(PERMISSIONS);

export const ROLE_PERMISSIONS = {
  super_admin: all,
  administrator: all.filter((p) => !['roles.manage', 'settings.manage'].includes(p)),
  admissions_officer: ['applications.view', 'applications.review', 'documents.issue', 'support.manage', 'reports.view'],
  registrar: ['students.view', 'students.manage', 'programmes.manage', 'results.approve', 'documents.issue', 'reports.view', 'applications.view'],
  finance_officer: ['finance.view', 'finance.manage', 'reports.view', 'students.view'],
  lecturer: ['courses.teach', 'results.record', 'students.view'],
  student: [],
  prospective_student: [],
};

export const STAFF_ROLES = [
  'super_admin',
  'administrator',
  'admissions_officer',
  'registrar',
  'finance_officer',
];

export function permissionsFor(roleSlugs) {
  const set = new Set();
  for (const slug of roleSlugs) for (const p of ROLE_PERMISSIONS[slug] || []) set.add(p);
  return [...set];
}
