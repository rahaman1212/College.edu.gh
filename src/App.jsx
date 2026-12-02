import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { LayoutDashboard, UserRound, BookOpen, GraduationCap, CalendarDays, Wallet, FileText, Library, Vote, Bell, MessageSquare, Megaphone, LifeBuoy, ClipboardList, Briefcase, Users, Settings, Image, Newspaper, CalendarClock, Quote, ShieldCheck, BarChart3, DatabaseBackup, Layers, Building2, Landmark, Award, Mail, ScrollText, ClipboardCheck, UserCog, Inbox, Handshake, Table2, Percent, Gift, ListChecks, Clock } from 'lucide-react';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout from './layouts/DashboardLayout';
import { Spinner } from './components/ui';
import { useAuth } from './features/AppProviders';
import { STAFF_ROLES, homeFor } from './lib/format';
import Home from './pages/public/Home';

const L = (f, name) => lazy(() => f().then((m) => ({ default: name ? m[name] : m.default })));
const info = () => import('./pages/public/InfoPages');
const media = () => import('./pages/public/Media');
const contact = () => import('./pages/public/Contact');
const prog = () => import('./pages/public/Programmes');
const auth = () => import('./pages/auth/AuthPages');
const shared = () => import('./pages/shared/Shared');
const stu = () => import('./pages/student/StudentPages');
const lec = () => import('./pages/lecturer/LecturerPages');
const adm = () => import('./pages/admin/AdminPages');
const res = () => import('./pages/admin/AdminResources');

const About = L(info, 'About'), Admissions = L(info, 'Admissions'), Legal = L(info, 'Legal'), GetInvolved = L(info, 'GetInvolved'), NotFound = L(info, 'NotFound');
const NewsList = L(media, 'NewsList'), NewsArticle = L(media, 'NewsArticle'), Announcements = L(media, 'Announcements'), Events = L(media, 'Events'), Gallery = L(media, 'Gallery'), Downloads = L(media, 'Downloads');
const Contact = L(contact, 'Contact'), StudentSupport = L(contact, 'StudentSupport'), AcademicCalendar = L(contact, 'AcademicCalendar'), Examinations = L(contact, 'Examinations'), LearningResources = L(contact, 'LearningResources'), Verify = L(contact, 'Verify');
const ProgrammesList = L(prog, 'ProgrammesList'), ProgrammeDetail = L(prog, 'ProgrammeDetail');
const Login = L(auth, 'Login'), Register = L(auth, 'Register'), ForgotPassword = L(auth, 'ForgotPassword'), ResetPassword = L(auth, 'ResetPassword'), VerifyEmail = L(auth, 'VerifyEmail');
const Apply = L(() => import('./pages/applicant/Apply')), Track = L(() => import('./pages/applicant/Track'));
const DocumentView = L(() => import('./pages/shared/DocumentView'));
const Notifications = L(shared, 'Notifications'), Messages = L(shared, 'Messages'), AccountSettings = L(shared, 'AccountSettings'), PortalAnnouncements = L(shared, 'PortalAnnouncements'), Tickets = L(shared, 'Tickets'), CareersAndLibrary = L(shared, 'CareersAndLibrary'), Surveys = L(shared, 'Surveys');

const S = Object.fromEntries(['StudentDashboard', 'StudentProfile', 'StudentCourses', 'StudentResults', 'StudentAttendance', 'StudentGraduation', 'StudentCalendar', 'StudentFinance', 'PaymentCallback', 'StudentLearning', 'StudentCourse', 'StudentDocuments', 'StudentInternships', 'StudentElections'].map((n) => [n, L(stu, n)]));
const LC = Object.fromEntries(['LecturerDashboard', 'LecturerCourses', 'LecturerCourse'].map((n) => [n, L(lec, n)]));
const A = Object.fromEntries(['AdminDashboard', 'AdminApplications', 'AdminApplication', 'AdminStudents', 'AdminUsers', 'AdminRoles', 'AdminResults', 'AdminFinance', 'AdminSettings', 'AdminPages', 'AdminGallery', 'AdminTickets', 'AdminDocRequests', 'AdminSubscribers', 'AdminAudit', 'AdminAnalytics', 'AdminBackups'].map((n) => [n, L(adm, n)]));
const R = Object.fromEntries(['Departments', 'Programmes', 'Courses', 'Grades', 'Sessions', 'Semesters', 'FeeStructures', 'Scholarships', 'News', 'Events', 'Testimonials', 'AnnouncementsAdmin', 'GalleryCategories', 'LibraryAdmin', 'CareersAdmin', 'AlumniAdmin', 'SurveysAdmin', 'ElectionsAdmin', 'CandidatesAdmin', 'StaffAttendance'].map((n) => [n, L(res, n)]));

const Fallback = () => <div className="flex min-h-[40vh] items-center justify-center"><Spinner className="h-8 w-8" /></div>;

/** Client-side guard for UX only — every API call is authorised again on the server. */
function Guard({ roles, staff }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Fallback />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  const ok = staff ? user.roles.some((r) => STAFF_ROLES.includes(r)) : user.roles.some((r) => roles.includes(r));
  if (!ok) return <Navigate to={homeFor(user)} replace />;
  return <Outlet />;
}
function RequireLogin() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Fallback />;
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: loc.pathname }} />;
}

const studentNav = [
  { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { group: 'Academics', items: [{ to: '/student/courses', label: 'Course registration', icon: ClipboardList }, { to: '/student/learning', label: 'My learning', icon: BookOpen }, { to: '/student/results', label: 'Results & GPA', icon: Award }, { to: '/student/attendance', label: 'Attendance', icon: ClipboardCheck }, { to: '/student/calendar', label: 'Calendar & exams', icon: CalendarDays }, { to: '/student/graduation', label: 'Graduation', icon: GraduationCap }] },
  { group: 'Finance & documents', items: [{ to: '/student/finance', label: 'Fees & payments', icon: Wallet }, { to: '/student/documents', label: 'Documents', icon: FileText }] },
  { group: 'Campus life', items: [{ to: '/student/announcements', label: 'Announcements', icon: Megaphone }, { to: '/student/messages', label: 'Messages', icon: MessageSquare }, { to: '/student/careers', label: 'Careers & library', icon: Library }, { to: '/student/internships', label: 'Internships', icon: Briefcase }, { to: '/student/elections', label: 'Elections', icon: Vote }, { to: '/student/surveys', label: 'Surveys', icon: ListChecks }, { to: '/student/support', label: 'Support', icon: LifeBuoy }] },
  { group: 'Account', items: [{ to: '/student/profile', label: 'Profile', icon: UserRound }, { to: '/student/notifications', label: 'Notifications', icon: Bell }] },
];
const lecturerNav = [
  { to: '/lecturer', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/lecturer/courses', label: 'My courses', icon: BookOpen },
  { to: '/lecturer/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/lecturer/messages', label: 'Messages', icon: MessageSquare },
  { to: '/lecturer/notifications', label: 'Notifications', icon: Bell },
];
const adminNav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { group: 'Admissions & students', items: [{ to: '/admin/applications', label: 'Applications', icon: Inbox }, { to: '/admin/students', label: 'Students', icon: GraduationCap }, { to: '/admin/document-requests', label: 'Document requests', icon: FileText }, { to: '/admin/alumni', label: 'Alumni', icon: Handshake }] },
  { group: 'Academics', items: [{ to: '/admin/programmes', label: 'Programmes', icon: Layers }, { to: '/admin/courses', label: 'Courses', icon: BookOpen }, { to: '/admin/departments', label: 'Departments', icon: Building2 }, { to: '/admin/sessions', label: 'Sessions', icon: CalendarDays }, { to: '/admin/semesters', label: 'Semesters', icon: CalendarClock }, { to: '/admin/grades', label: 'Grading scale', icon: Table2 }, { to: '/admin/results', label: 'Results approval', icon: ClipboardCheck }] },
  { group: 'Finance', items: [{ to: '/admin/finance', label: 'Invoices & payments', icon: Wallet }, { to: '/admin/fee-structures', label: 'Fee structures', icon: Percent }, { to: '/admin/scholarships', label: 'Scholarships', icon: Gift }] },
  { group: 'Website', items: [{ to: '/admin/settings', label: 'Settings & branding', icon: Settings }, { to: '/admin/pages', label: 'Page content', icon: ScrollText }, { to: '/admin/news', label: 'News', icon: Newspaper }, { to: '/admin/events', label: 'Events', icon: CalendarClock }, { to: '/admin/gallery', label: 'Gallery', icon: Image }, { to: '/admin/gallery-categories', label: 'Gallery categories', icon: Layers }, { to: '/admin/testimonials', label: 'Testimonials', icon: Quote }, { to: '/admin/announcements', label: 'Announcements', icon: Megaphone }, { to: '/admin/subscribers', label: 'Subscribers', icon: Mail }] },
  { group: 'Modules', items: [{ to: '/admin/library', label: 'Library', icon: Library }, { to: '/admin/careers', label: 'Careers', icon: Briefcase }, { to: '/admin/surveys', label: 'Surveys', icon: ListChecks }, { to: '/admin/elections', label: 'Elections', icon: Vote }, { to: '/admin/election-candidates', label: 'Candidates', icon: Users }, { to: '/admin/tickets', label: 'Support tickets', icon: LifeBuoy }, { to: '/admin/staff-attendance', label: 'Staff attendance', icon: Clock }] },
  { group: 'System', items: [{ to: '/admin/users', label: 'Users & staff', icon: UserCog }, { to: '/admin/roles', label: 'Roles & permissions', icon: ShieldCheck }, { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 }, { to: '/admin/audit', label: 'Audit logs', icon: ScrollText }, { to: '/admin/backups', label: 'Backups', icon: DatabaseBackup }, { to: '/admin/messages', label: 'Messages', icon: MessageSquare }, { to: '/admin/notifications', label: 'Notifications', icon: Bell }] },
];

export default function App() {
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="about/:key?" element={<About />} />
          <Route path="admissions/:key?" element={<Admissions />} />
          <Route path="apply" element={<Apply />} />
          <Route path="track-application" element={<Track />} />
          <Route path="academics" element={<ProgrammesList />} />
          <Route path="academics/:slug" element={<ProgrammeDetail />} />
          <Route path="news" element={<NewsList />} />
          <Route path="news/:slug" element={<NewsArticle />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="events" element={<Events />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="gallery/videos" element={<Gallery videos />} />
          <Route path="downloads" element={<Downloads />} />
          <Route path="get-involved" element={<GetInvolved />} />
          <Route path="calendar" element={<AcademicCalendar />} />
          <Route path="examinations" element={<Examinations />} />
          <Route path="student-support" element={<StudentSupport />} />
          <Route path="student-announcements" element={<Announcements audience="students" />} />
          <Route path="learning-resources" element={<LearningResources />} />
          <Route path="contact" element={<Contact />} />
          <Route path="verify/:code?" element={<Verify />} />
          <Route path="privacy" element={<Legal pageKey="privacy" />} />
          <Route path="terms" element={<Legal pageKey="terms" />} />
          <Route path="media" element={<Navigate to="/news" replace />} />
          <Route path="students" element={<Navigate to="/student-support" replace />} />
          <Route path="register" element={<Register />} />
          <Route path="login" element={<Login />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route element={<RequireLogin />}><Route path="documents/:type/:id?" element={<DocumentView />} /></Route>

        <Route element={<Guard roles={['student']} />}>
          <Route path="student" element={<DashboardLayout items={studentNav} title="Student portal" notificationsPath="/student/notifications" />}>
            <Route index element={<S.StudentDashboard />} />
            <Route path="profile" element={<S.StudentProfile />} />
            <Route path="courses" element={<S.StudentCourses />} />
            <Route path="results" element={<S.StudentResults />} />
            <Route path="attendance" element={<S.StudentAttendance />} />
            <Route path="graduation" element={<S.StudentGraduation />} />
            <Route path="calendar" element={<S.StudentCalendar />} />
            <Route path="finance" element={<S.StudentFinance />} />
            <Route path="payment/callback" element={<S.PaymentCallback />} />
            <Route path="learning" element={<S.StudentLearning />} />
            <Route path="learning/:id" element={<S.StudentCourse />} />
            <Route path="documents" element={<S.StudentDocuments />} />
            <Route path="internships" element={<S.StudentInternships />} />
            <Route path="elections" element={<S.StudentElections />} />
            <Route path="careers" element={<CareersAndLibrary />} />
            <Route path="surveys" element={<Surveys />} />
            <Route path="support" element={<Tickets />} />
            <Route path="announcements" element={<PortalAnnouncements />} />
            <Route path="messages" element={<Messages />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="account" element={<AccountSettings />} />
          </Route>
        </Route>

        <Route element={<Guard roles={['lecturer']} />}>
          <Route path="lecturer" element={<DashboardLayout items={lecturerNav} title="Lecturer portal" notificationsPath="/lecturer/notifications" />}>
            <Route index element={<LC.LecturerDashboard />} />
            <Route path="courses" element={<LC.LecturerCourses />} />
            <Route path="courses/:id" element={<LC.LecturerCourse />} />
            <Route path="announcements" element={<PortalAnnouncements />} />
            <Route path="messages" element={<Messages />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="account" element={<AccountSettings />} />
          </Route>
        </Route>

        <Route element={<Guard staff />}>
          <Route path="admin" element={<DashboardLayout items={adminNav} title="Administration" notificationsPath="/admin/notifications" />}>
            <Route index element={<A.AdminDashboard />} />
            <Route path="applications" element={<A.AdminApplications />} />
            <Route path="applications/:id" element={<A.AdminApplication />} />
            <Route path="students" element={<A.AdminStudents />} />
            <Route path="users" element={<A.AdminUsers />} />
            <Route path="roles" element={<A.AdminRoles />} />
            <Route path="results" element={<A.AdminResults />} />
            <Route path="finance" element={<A.AdminFinance />} />
            <Route path="settings" element={<A.AdminSettings />} />
            <Route path="pages" element={<A.AdminPages />} />
            <Route path="gallery" element={<A.AdminGallery />} />
            <Route path="tickets" element={<A.AdminTickets />} />
            <Route path="document-requests" element={<A.AdminDocRequests />} />
            <Route path="subscribers" element={<A.AdminSubscribers />} />
            <Route path="audit" element={<A.AdminAudit />} />
            <Route path="analytics" element={<A.AdminAnalytics />} />
            <Route path="backups" element={<A.AdminBackups />} />
            <Route path="departments" element={<R.Departments />} />
            <Route path="programmes" element={<R.Programmes />} />
            <Route path="courses" element={<R.Courses />} />
            <Route path="grades" element={<R.Grades />} />
            <Route path="sessions" element={<R.Sessions />} />
            <Route path="semesters" element={<R.Semesters />} />
            <Route path="fee-structures" element={<R.FeeStructures />} />
            <Route path="scholarships" element={<R.Scholarships />} />
            <Route path="news" element={<R.News />} />
            <Route path="events" element={<R.Events />} />
            <Route path="testimonials" element={<R.Testimonials />} />
            <Route path="announcements" element={<R.AnnouncementsAdmin />} />
            <Route path="gallery-categories" element={<R.GalleryCategories />} />
            <Route path="library" element={<R.LibraryAdmin />} />
            <Route path="careers" element={<R.CareersAdmin />} />
            <Route path="alumni" element={<R.AlumniAdmin />} />
            <Route path="surveys" element={<R.SurveysAdmin />} />
            <Route path="elections" element={<R.ElectionsAdmin />} />
            <Route path="election-candidates" element={<R.CandidatesAdmin />} />
            <Route path="staff-attendance" element={<R.StaffAttendance />} />
            <Route path="messages" element={<Messages />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="account" element={<AccountSettings />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
