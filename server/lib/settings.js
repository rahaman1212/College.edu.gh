// Registry of editable system settings: who may edit each, whether it is exposed publicly, and its default.
// Values flagged `placeholder` are NOT verified institutional facts and are labelled as such in the UI.

export const SETTING_DEFS = {
  // Branding (Super Admin / settings.manage)
  college_name: { perm: 'settings.manage', public: true, group: 'Branding', label: 'College name', value: 'NEW LIFE COLLEGE' },
  tagline: { perm: 'settings.manage', public: true, group: 'Branding', label: 'Tagline', value: 'Empowering Minds. Transforming Futures.' },
  logo_path: { perm: 'settings.manage', public: true, group: 'Branding', label: 'Logo', value: '', type: 'image' },
  favicon_path: { perm: 'settings.manage', public: true, group: 'Branding', label: 'Favicon', value: '', type: 'image' },
  brand_royal: { perm: 'settings.manage', public: true, group: 'Branding', label: 'Royal blue', value: '#123B75', type: 'color' },
  brand_navy: { perm: 'settings.manage', public: true, group: 'Branding', label: 'Navy blue', value: '#071A35', type: 'color' },

  // Homepage / site content (cms.manage)
  hero_media_path: { perm: 'cms.manage', public: true, group: 'Homepage', label: 'Hero background (image or MP4)', value: '', type: 'media' },
  welcome_image_path: { perm: 'cms.manage', public: true, group: 'Homepage', label: 'Welcome section photograph', value: '', type: 'image' },
  stats_students: { perm: 'cms.manage', public: true, group: 'Homepage', label: 'Student population', value: '0', placeholder: true },
  stats_programmes: { perm: 'cms.manage', public: true, group: 'Homepage', label: 'Academic programmes', value: '4', placeholder: true },
  stats_lecturers: { perm: 'cms.manage', public: true, group: 'Homepage', label: 'Qualified lecturers', value: '0', placeholder: true },
  stats_years: { perm: 'cms.manage', public: true, group: 'Homepage', label: 'Years of excellence', value: '0', placeholder: true },
  stats_verified: { perm: 'cms.manage', public: true, group: 'Homepage', label: 'Statistics verified? (true/false)', value: 'false' },

  // Contact & social (cms.manage)
  contact_email: { perm: 'cms.manage', public: true, group: 'Contact', label: 'General email', value: '' },
  admissions_email: { perm: 'cms.manage', public: true, group: 'Contact', label: 'Admissions email', value: '' },
  contact_phone: { perm: 'cms.manage', public: true, group: 'Contact', label: 'Telephone', value: '' },
  whatsapp_number: { perm: 'cms.manage', public: true, group: 'Contact', label: 'WhatsApp number (digits with country code, e.g. 233…)', value: '' },
  contact_address: { perm: 'cms.manage', public: true, group: 'Contact', label: 'Address', value: '' },
  office_hours: { perm: 'cms.manage', public: true, group: 'Contact', label: 'Office hours', value: '' },
  social_facebook: { perm: 'cms.manage', public: true, group: 'Social', label: 'Facebook URL', value: '' },
  social_instagram: { perm: 'cms.manage', public: true, group: 'Social', label: 'Instagram URL', value: '' },
  social_x: { perm: 'cms.manage', public: true, group: 'Social', label: 'X (Twitter) URL', value: '' },
  social_youtube: { perm: 'cms.manage', public: true, group: 'Social', label: 'YouTube URL', value: '' },
  social_linkedin: { perm: 'cms.manage', public: true, group: 'Social', label: 'LinkedIn URL', value: '' },

  // SEO (cms.manage)
  seo_title: { perm: 'cms.manage', public: true, group: 'SEO', label: 'Default page title', value: 'NEW LIFE COLLEGE — Empowering Minds. Transforming Futures.' },
  seo_description: { perm: 'cms.manage', public: true, group: 'SEO', label: 'Default meta description', value: 'NEW LIFE COLLEGE offers quality education in Business, Accounting, Computing and Healthcare.' },
  og_image_path: { perm: 'cms.manage', public: true, group: 'SEO', label: 'Social sharing image', value: '', type: 'image' },

  // Admissions & academics (settings.manage)
  admissions_open: { perm: 'settings.manage', public: true, group: 'Admissions', label: 'Applications open? (true/false)', value: 'true' },
  current_intake: { perm: 'settings.manage', public: true, group: 'Admissions', label: 'Current intake label', value: '' },
  graduation_credits_required: { perm: 'settings.manage', public: false, group: 'Academics', label: 'Credit hours required to graduate', value: '120' },
  graduation_min_cgpa: { perm: 'settings.manage', public: false, group: 'Academics', label: 'Minimum CGPA to graduate', value: '1.5' },

  // Payments, notifications, backups (settings.manage)
  payment_provider: { perm: 'settings.manage', public: false, group: 'Payments', label: 'Payment provider', value: 'paystack' },
  payment_currency: { perm: 'settings.manage', public: true, group: 'Payments', label: 'Currency', value: 'GHS' },
  bank_transfer_details: { perm: 'settings.manage', public: true, group: 'Payments', label: 'Bank transfer instructions shown to students', value: '' },
  notify_email_enabled: { perm: 'settings.manage', public: false, group: 'Notifications', label: 'Send email notifications (true/false)', value: 'true' },
  notify_sms_enabled: { perm: 'settings.manage', public: false, group: 'Notifications', label: 'SMS notifications (requires an SMS gateway — not yet connected)', value: 'false' },
  backup_retention_days: { perm: 'settings.manage', public: false, group: 'Backups', label: 'Keep backups for (days)', value: '30' },
};
