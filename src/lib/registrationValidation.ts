import type { PublicUser } from '../types';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'zoho.com',
  'gmx.com',
  'gmx.net',
  'fastmail.com',
  'mail.com',
  'comcast.net',
  'verizon.net',
  'att.net',
  'sbcglobal.net',
  'cox.net',
  'charter.net',
]);

const SCHOOL_DOMAIN_TOKENS = [
  'school',
  'schools',
  'student',
  'students',
  'district',
  'usd',
  'isd',
  'cusd',
  'pusd',
  'hsd',
  'lausd',
  'academy',
  'highschool',
  'middleschool',
  'elementary',
  'k12',
];

const SCHOOL_TLD_RE = /(?:^|\.)(?:edu|k12|ac|sch)(?:\.[a-z]{2,3})?$/i;

export function isSchoolOrDistrictEmail(rawEmail: string): boolean {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return false;
  const domain = email.split('@')[1] || '';
  if (!domain) return false;
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return false;
  if (SCHOOL_TLD_RE.test(domain) || domain.includes('.edu.') || domain.includes('.k12.') || domain.includes('.ac.') || domain.includes('.sch.')) {
    return true;
  }
  const labels = domain.split('.');
  const bodyLabels = labels.slice(0, -1);
  return bodyLabels.some((label) => {
    const clean = label.toLowerCase();
    return SCHOOL_DOMAIN_TOKENS.some((tok) => {
      if (tok.length <= 3) {
        return clean === tok || clean.endsWith(tok) || clean.startsWith(`${tok}-`) || clean.endsWith(`-${tok}`);
      }
      return clean.includes(tok);
    });
  });
}

export function isPersonalEmail(rawEmail: string): boolean {
  const email = rawEmail.trim().toLowerCase();
  if (email.length < 5 || email.length > 160 || !EMAIL_RE.test(email)) return false;
  return !isSchoolOrDistrictEmail(email);
}

export function getPersonalEmailError(rawEmail: string): string | null {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return 'Please enter your personal email address.';
  if (!EMAIL_RE.test(email)) return 'Please enter a valid email address.';
  if (isSchoolOrDistrictEmail(email)) {
    return 'Please use a personal email address (not a school, district, or .edu/.k12 email).';
  }
  return null;
}

export function isValidPhoneNumber(rawPhone: string): boolean {
  const trimmed = rawPhone.trim();
  if (!trimmed || trimmed.length > 30) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function hasRequiredSignupDetails(user: PublicUser | null): boolean {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'staff') return true;
  const hasDistrict = Boolean(user.districtName && user.districtName.trim().length >= 2);
  const hasSchool = Boolean(user.schoolName && user.schoolName.trim().length >= 2);
  const hasPhone = Boolean(user.phoneNumber && isValidPhoneNumber(user.phoneNumber));
  const hasTerms = Boolean(user.acceptedTermsAt && user.acceptedTermsAt.trim().length > 0);
  return hasDistrict && hasSchool && hasPhone && hasTerms;
}
