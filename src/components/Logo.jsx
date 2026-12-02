import { useSite } from '../features/AppProviders';

/** Graduation-cap mark. Replaced automatically by the uploaded logo once an administrator sets one. */
export function CapMark({ className = 'h-10 w-10' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="NEW LIFE COLLEGE graduation cap">
      <defs>
        <linearGradient id="capg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#60a5fa" /><stop offset="1" stopColor="#1d5cb8" /></linearGradient>
        <linearGradient id="capb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#eaf3ff" /><stop offset="1" stopColor="#9cc4f5" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="#071a35" />
      <rect x="1" y="1" width="62" height="62" rx="17" fill="none" stroke="#3b82f6" strokeOpacity=".45" />
      <path d="M18 33v9.5c0 3.6 6.3 7.5 14 7.5s14-3.9 14-7.5V33l-14 6.6z" fill="url(#capb)" />
      <path d="M32 13 7 25.5 32 38l25-12.5z" fill="url(#capg)" />
      <path d="M32 13 57 25.5 32 38" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" />
      <path d="M54.5 27v13" stroke="#eaf3ff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="54.5" cy="43" r="2.8" fill="#60a5fa" />
    </svg>
  );
}

export default function Logo({ compact = false, className = '', light = false }) {
  const { settings } = useSite();
  const name = settings.college_name || 'NEW LIFE COLLEGE';
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {settings.logo_path
        ? <img src={`/uploads/public/${settings.logo_path}`} alt={`${name} logo`} className="h-10 w-10 rounded-xl object-contain" />
        : <CapMark />}
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={`font-display text-[15px] font-extrabold tracking-[0.08em] ${light ? 'text-white' : ''}`}>{name}</span>
          <span className={`mt-1 hidden text-[9.5px] font-medium tracking-[0.12em] sm:block ${light ? 'text-blue-200' : 'muted'}`}>EMPOWERING MINDS</span>
        </span>
      )}
    </span>
  );
}
