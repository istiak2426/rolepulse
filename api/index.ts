import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import multer from 'multer';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfile,
  CvTemplateInfo,
  EvaluatedJob,
  JobEvaluation,
  JobListing,
  JobSource,
  NotificationRecord,
  ResumeInfo,
  RoleCategory,
  SyncMeta,
  WorkMode,
} from '../src/types';

const DEFAULT_ENABLED_SOURCES: JobSource[] = [
  'Bdjobs Live',
  'LinkedIn Feed',
  'Nextjobz BD',
  'Remotive Live',
  'RemoteOK Live',
  'Jobicy Live',
  'Himalayas Live',
  'Arbeitnow Live',
  'WeWorkRemotely Live',
];

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS
  ? path.join('/tmp', 'rolepulse-data')
  : path.join(process.cwd(), 'data');
const RESUMES_DIR = path.join(DATA_DIR, 'resumes');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

try {
  fs.mkdirSync(RESUMES_DIR, { recursive: true });
} catch {
  // Serverless environments fall back to in-memory storage if directory creation fails
}

let memoryStore: StoreData | null = null;
const memoryResumes = new Map<string, { buffer: Buffer; mimeType: string }>();

const STATUS_BN: Record<ApplicationStatus, string> = {
  Applied: 'আবেদন করা হয়েছে',
  Screening: 'স্ক্রিনিং',
  Interview: 'ইন্টারভিউ',
  Offer: 'অফার',
  Rejected: 'প্রত্যাখ্যাত',
  Withdrawn: 'প্রত্যাহারকৃত',
};

const WORK_MODE_BN: Record<WorkMode, string> = {
  Any: 'যেকোনো',
  Remote: 'রিমোট',
  Hybrid: 'হাইব্রিড',
  'On-site': 'অফিসে',
};

const KNOWN_SKILLS = [
  // Tech, Enterprise Ops, Engineering, SOC
  'HTML',
  'CSS',
  'TypeScript',
  'JavaScript',
  'React',
  'Next.js',
  'Node.js',
  'Express',
  'Python',
  'Django',
  'FastAPI',
  'Go',
  'Rust',
  'Java',
  'Spring Boot',
  'C#',
  '.NET',
  'ASP.NET',
  'C++',
  'Ruby',
  'Rails',
  'PHP',
  'Laravel',
  'SQL',
  'SQL Server',
  'MariaDB',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Supabase',
  'Redis',
  'ETL',
  'GraphQL',
  'REST API',
  'gRPC',
  'Kafka',
  'RabbitMQ',
  'AWS',
  'GCP',
  'Azure',
  'Docker',
  'Kubernetes',
  'Terraform',
  'CI/CD',
  'GitHub Actions',
  'Git',
  'Tailwind CSS',
  'Vue.js',
  'Angular',
  'Svelte',
  'React Native',
  'Swift',
  'Kotlin',
  'Flutter',
  'PyTorch',
  'TensorFlow',
  'Machine Learning',
  'LLM',
  'Elasticsearch',
  'Snowflake',
  'Spark',
  'Playwright',
  'Jest',
  'Vitest',
  'Linux',
  'Windows Server',
  'Active Directory',
  'TCP/IP',
  'DNS',
  'IT Operations',
  'Application Support',
  'Incident Troubleshooting',
  'Access Management',
  'SIEM',
  'Log Analysis',
  'Incident Triage',
  'Threat Intelligence',
  'Vulnerability Management',
  'Microservices',
  // Sales, Marketing, Growth & Commercial Ops
  'B2B Sales',
  'SaaS Sales',
  'Business Development',
  'Lead Generation',
  'Account Management',
  'Client Relationship',
  'Cold Outreach',
  'Digital Marketing',
  'SEO',
  'SEM',
  'Google Ads',
  'Meta Ads',
  'Social Media Marketing',
  'Content Marketing',
  'Email Marketing',
  'CRM',
  'HubSpot',
  'Salesforce',
  'Market Research',
  'Copywriting',
  'Sales Strategy',
  'Performance Marketing',
  'Data Validation',
  'SQL Reporting',
  'Query Optimization',
  'Python Automation',
  'Elastic',
  'Wazuh',
  'OAuth',
  'OIDC',
  'LLM-assisted workflows',
  'Stakeholder Communication',
];

const DEFAULT_CV_TEMPLATE_TEXT = `SHAH ISTIAK SHANTO
{{TARGET_HEADLINE}} — I find what's slowing business down, and fix it
Dhaka, Bangladesh | +8801748008483 | istiak2426@gmail.com
Portfolio: https://shahistiakshanto.netlify.app/ | LinkedIn: https://www.linkedin.com/in/istiak2426 | GitHub: https://github.com/istiak2426

HOW I WORK
- I listen for the pain: Sit between business, product/editorial, and infrastructure teams to pinpoint what is actually broken before touching code.
- I translate: Explain technical findings and operational bottlenecks to non-technical stakeholders in plain language so decisions happen faster.
- I map problems to solutions: Slow reports, repeated manual work, or broken data — turn each into a clean, working fix.

TOOLKIT
- Data: SQL Server, MariaDB, SQL reporting, query optimization, ETL, data validation
- Automation & Software: Python, C#, JavaScript, ASP.NET, Node.js, REST APIs, Git
- Systems & Ops: Windows Server, Linux, enterprise application support, user access management
- Learning & Security: Elastic/Wazuh log analysis, OAuth/OIDC, LLM-assisted workflows

PROBLEMS I'VE SOLVED
- Slow, unreliable reports -> rebuilt SQL reports and optimized queries to improve reporting performance.
- Repetitive manual data work -> automated recurring data transformation with Python.
- Production data issues -> validated data and worked with business and infrastructure teams to restore reliable service.
- Editorial teams needing tools that work -> integrated REST APIs and built features for a high-traffic news platform.
- A national project at massive scale -> supported deployment and troubleshooting of software on 400,000+ tablets (Jonoshumari 2022).

EXPERIENCE
ENTERPRISE APPLICATION EXECUTIVE | Prothom Alo | Mar 2024 – Present
- SQL reporting, Python automation, enterprise application support, access management, and clear documentation for stakeholders.

JUNIOR SOFTWARE ENGINEER | bdnews24.com | Jun 2022 – Feb 2024
- Query optimization, production issue investigation, and REST API integration for editorial workflows.

IT INTERN | Walton Digi-Tech Industries Ltd. | Jan 2022 – Jun 2022
- Enterprise software deployment and troubleshooting across a 400,000+ device fleet.

EDUCATION
- B.Sc. in Computer Science & Engineering — Bangladesh University of Business & Technology (BUBT), 2015–2019 (CGPA: 2.95/4.00)
- Higher Secondary Certificate — Bangladesh Navy College, Dhaka, 2012–2014 (GPA: 4.80/5.00)`;

const DEFAULT_COVER_LETTER_TEMPLATE_TEXT = `Dear {{recruiterNameOrTeam}},

I am writing to express my strong interest in the {{jobTitle}} position at {{company}}. With 5+ years of hands-on experience spanning enterprise application operations, full-stack software development, data/SQL reporting, and cross-functional stakeholder collaboration at Prothom Alo and bdnews24.com, I am confident in my ability to deliver measurable impact for your team.

[Tailor 1-2 paragraphs directly addressing the company's job description, highlighted skills, and how Shanto's verified background translates to value]

You can review my portfolio and technical projects at https://shahistiakshanto.netlify.app/ and LinkedIn at https://www.linkedin.com/in/istiak2426. I would welcome the opportunity to connect for a brief discussion at your convenience.

Best regards,
Shah Istiak Shanto
Dhaka, Bangladesh
Phone: +8801748008483
Email: istiak2426@gmail.com`;

function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function cleanMojibake(input: string): string {
  if (!input) return '';
  let out = decodeHtmlEntities(input);
  out = out
    .replace(/â€”/g, '—')
    .replace(/â€“/g, '–')
    .replace(/â€™/g, "'")
    .replace(/â€˜/g, "'")
    .replace(/â€œ/g, '"')
    .replace(/â€\x9d|â€/g, '"')
    .replace(/â€¢/g, '•')
    .replace(/Â /g, ' ')
    .replace(/Â/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return out;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractSkillsFromText(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = escapeRegex(skill);
    const pattern = new RegExp(`(^|[^a-zA-Z0-9+#.])${escaped}([^a-zA-Z0-9+#.]|$)`, 'i');
    if (pattern.test(text)) {
      found.push(skill);
    }
  }
  return Array.from(new Set(found));
}

function extractReadablePdfText(buffer: Buffer): string {
  const rawLatin = buffer.toString('latin1');
  const chunks: string[] = [];

  const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(rawLatin)) !== null) {
    const streamSlice = Buffer.from(match[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(streamSlice).toString('utf8');
      chunks.push(inflated);
    } catch {
      chunks.push(match[1]);
    }
  }

  const combined = chunks.length > 0 ? chunks.join('\n') : rawLatin;

  const textFragments: string[] = [];
  const literalRegex = /\(([^()\\]{2,200})\)/g;
  let litMatch: RegExpExecArray | null;
  while ((litMatch = literalRegex.exec(combined)) !== null) {
    const cleaned = litMatch[1].replace(/[^\x20-\x7E\n\r\t]/g, ' ').trim();
    if (cleaned.length >= 2 && /[a-zA-Z]/.test(cleaned)) {
      textFragments.push(cleaned);
    }
  }

  if (textFragments.length > 8) {
    return textFragments.join(' ').replace(/\s+/g, ' ').trim();
  }

  const asciiRuns = buffer
    .toString('utf8')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return asciiRuns.slice(0, 12000);
}

function extractResumeText(buffer: Buffer, filename: string, mimeType: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    return extractReadablePdfText(buffer);
  }
  if (lower.endsWith('.docx')) {
    const raw = buffer.toString('utf8');
    const stripped = raw.replace(/<[^>]+>/g, ' ').replace(/[^\x20-\x7E\n\r\t]/g, ' ');
    return stripped.replace(/\s+/g, ' ').trim().slice(0, 15000);
  }
  return buffer.toString('utf8').slice(0, 20000);
}

function parseSalaryFromText(
  text: string
): { min: number | null; max: number | null; currency?: 'BDT' | 'USD' } {
  if (!text) return { min: null, max: null };

  const bdtRange = text.match(
    /(?:tk\.?|bdt|৳)\s*(\d{2,3}(?:,\d{3})+|\d{2,3}\s*[kK]|\d{5,6})\s*[-–to]+\s*(?:tk\.?|bdt|৳)?\s*(\d{2,3}(?:,\d{3})+|\d{2,3}\s*[kK]|\d{5,6})/i
  );
  if (bdtRange) {
    const normBdt = (val: string) => {
      const clean = val.replace(/[\s,]/g, '').toLowerCase();
      if (clean.endsWith('k')) return parseInt(clean.slice(0, -1), 10) * 1000;
      const num = parseInt(clean, 10);
      return num < 1000 ? num * 1000 : num;
    };
    const min = normBdt(bdtRange[1]);
    const max = normBdt(bdtRange[2]);
    if (min >= 12000 && max >= min && max <= 2000000) {
      return { min, max, currency: 'BDT' };
    }
  }

  const singleBdt = text.match(/(?:tk\.?|bdt|৳)\s*(\d{2,3}(?:,\d{3})+|\d{5,6})/i);
  if (singleBdt) {
    const val = parseInt(singleBdt[1].replace(/,/g, ''), 10);
    if (val >= 15000 && val <= 1500000) {
      return { min: val, max: val, currency: 'BDT' };
    }
  }

  const rangeMatch = text.match(
    /\$\s*(\d{2,3}(?:,\d{3})+|\d{2,3}\s*[kK])\s*[-–to]+\s*\$?\s*(\d{2,3}(?:,\d{3})+|\d{2,3}\s*[kK])/
  );
  if (rangeMatch) {
    const normalize = (val: string) => {
      const clean = val.replace(/[\s,]/g, '').toLowerCase();
      if (clean.endsWith('k')) return parseInt(clean.slice(0, -1), 10) * 1000;
      const num = parseInt(clean, 10);
      return num < 1000 ? num * 1000 : num;
    };
    const min = normalize(rangeMatch[1]);
    const max = normalize(rangeMatch[2]);
    if (min >= 25000 && max >= min && max <= 900000) {
      return { min, max, currency: 'USD' };
    }
  }

  const singleMatch = text.match(/\$\s*(\d{2,3}(?:,\d{3})+|\d{2,3}\s*[kK])/);
  if (singleMatch) {
    const clean = singleMatch[1].replace(/[\s,]/g, '').toLowerCase();
    const num = clean.endsWith('k')
      ? parseInt(clean.slice(0, -1), 10) * 1000
      : parseInt(clean, 10);
    if (num >= 30000 && num <= 700000) {
      return { min: num, max: Math.round(num * 1.15), currency: 'USD' };
    }
  }

  return { min: null, max: null };
}

function classifyRole(
  title: string,
  extraText = '',
  includeSalesMarketing = true
): RoleCategory | null {
  const cleanTitle = cleanMojibake(title).toLowerCase();
  if (!cleanTitle) return null;

  // Hard exclusions for unrelated industries/trades on job title
  if (
    /\b(nurse|phlebotomist|medical|doctor|physician|pharmacist|endoscopy|laparoscopy|speech.?language|therapist|spoken english|teacher|lecturer|professor|legal advisor|advocate|driver|chef|cook|cleaner|sweeper|peon|security guard|electrician|mechanic|civil engineer|mechanical engineer|architect|structural|power supply|rail|metro|garments|merchandiser|sewing|receptionist|front desk|office assistant|housekeeping|delivery rider|linguist|translator|interpreter|mtpe)\b/i.test(
      cleanTitle
    )
  ) {
    return null;
  }

  // Strict word-boundary tech check on title (avoid substring traps like "Schwerpunkt" -> "erp")
  const techTitlePattern =
    /\b(frontend|front-end|backend|back-end|full.?stack|software engineer|software developer|enterprise application|system engineer|systems engineer|system admin|systems admin|platform engineer|devops|site reliability|sre|cloud engineer|network engineer|web developer|it operations|it executive|it officer|it support|application support|technical support|support engineer|soc analyst|security operations|cybersecurity|information security|security analyst|database|etl|erp|react|next\.js|node\.?js|java|spring|\.net|asp\.net|c#|kubernetes|terraform|qa engineer|sdet|data engineer|data analyst|python developer)\b/i;

  if (techTitlePattern.test(cleanTitle)) {
    return 'Tech';
  }

  // Fallback check if title says "engineer" or "developer" + extraText has software stack
  if (/\b(developer|programmer|software|it specialist|sysadmin)\b/i.test(cleanTitle)) {
    return 'Tech';
  }
  if (
    /\bengineer\b/i.test(cleanTitle) &&
    /\b(react|node|typescript|javascript|python|\.net|java|sql|linux|aws|docker|kubernetes|cloud|software|backend|frontend|api)\b/i.test(
      `${cleanTitle} ${extraText}`.toLowerCase()
    )
  ) {
    return 'Tech';
  }

  if (includeSalesMarketing) {
    const salesMktPattern =
      /\b(sales|business development|account executive|account manager|key account|marketing|digital marketing|growth|brand manager|seo|sem|performance marketing|social media|content marketing|content strategist|b2b|it sales|saas sales|lead generation|relationship manager|client success|customer success|crm|territory manager|area sales|regional sales|sales executive|sales officer|marketing executive|marketing manager)\b/i;
    if (salesMktPattern.test(cleanTitle)) {
      return 'Sales & Marketing';
    }
  }

  return null;
}

function isLocationCompatible(
  jobLocation: string,
  targetLocation: string,
  workMode: Exclude<WorkMode, 'Any'>
): boolean {
  const loc = cleanMojibake(jobLocation).toLowerCase();
  const target = (targetLocation || 'Dhaka, Bangladesh').toLowerCase();
  const wantsBangladesh =
    target.includes('dhaka') || target.includes('bangladesh') || target === 'bd';

  if (!wantsBangladesh) return true;

  // Always accept Bangladesh cities/regions
  if (
    /\b(dhaka|bangladesh|chittagong|chattogram|sylhet|rajshahi|khulna|gazipur|narayanganj|uttara|banani|gulshan|mohakhali|dhanmondi|mirpur|motijheel|baridhara|karwan|badda|anywhere in bangladesh|bd)\b/i.test(
      loc
    )
  ) {
    return true;
  }

  // Non-remote foreign locations are not compatible for Dhaka-based candidate
  if (workMode !== 'Remote') {
    return false;
  }

  // Reject country/region-locked remote roles outside Bangladesh (check both location and title)
  if (
    /\b(us only|usa only|u\.s\.|united states|texas|california|new york|florida|canada|toronto|uk only|united kingdom|london|germany|german|berlin|cologne|munich|france|french|spain|spanish|italy|italian|netherlands|dutch|europe only|eu only|emea only|latam|argentina|mexico|brazil|colombia|australia|sydney|melbourne|india|philippines|pakistan|nigeria|egypt|kenya|poland|polish|portugal|romania|ukraine|georgian|kazakh|russian)\b/i.test(
      loc
    )
  ) {
    return false;
  }

  // Accept genuine global / APAC / remote roles
  return (
    !loc ||
    /\b(worldwide|global|anywhere|remote|asia|apac|south asia|international|100% remote)\b/i.test(
      loc
    )
  );
}

function extractContactDetails(
  text: string,
  companyName: string,
  existingCompanyLinkedin?: string
): {
  recruiterEmail?: string;
  recruiterPhone?: string;
  companyLinkedinUrl: string;
  recruiterLinkedinUrl: string;
} {
  const cleanText = cleanMojibake(text);

  // Extract valid recruiter/HR email (ignoring system/noreply/example addresses)
  const emailMatches = cleanText.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
  );
  const recruiterEmail = (emailMatches || []).find((email) => {
    const lower = email.toLowerCase();
    return (
      !lower.includes('noreply') &&
      !lower.includes('no-reply') &&
      !lower.includes('example.') &&
      !lower.includes('sentry.') &&
      !lower.includes('wixpress') &&
      !lower.includes('linkedin.com') &&
      !lower.includes('bdjobs.com') &&
      !lower.includes('nextjobz.com') &&
      !lower.includes('remotive.com') &&
      !lower.includes('remoteok.') &&
      !lower.includes('w3.org') &&
      !lower.includes('schema.org') &&
      !lower.endsWith('.png') &&
      !lower.endsWith('.jpg')
    );
  });

  // Extract Bangladesh mobile (+8801[3-9]... or strict 01[3-9]...) or explicit labeled international phone
  const bdPhoneMatch = cleanText.match(/(?:(?:\+?880)[-\s]?1[3-9]\d{2}[-\s]?\d{6}|\b01[3-9]\d{2}[-\s]?\d{6})\b/);
  const intlPhoneMatch = cleanText.match(
    /(?:phone|tel|call|whatsapp|hotline|mobile)[:\s]*(\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,5})/i
  );
  const candidatePhone = bdPhoneMatch
    ? bdPhoneMatch[0].replace(/\s+/g, '')
    : intlPhoneMatch
      ? intlPhoneMatch[1].trim()
      : undefined;
  // Filter out known Nextjobz site-wide support phone if accidentally matched
  const recruiterPhone =
    candidatePhone && candidatePhone.replace(/\D/g, '').endsWith('1335172200')
      ? undefined
      : candidatePhone;

  const cleanCompany = cleanMojibake(companyName || '')
    .replace(/\b(ltd\.?|limited|inc\.?|llc|pvt\.?|plc|corp\.?)\b/gi, '')
    .trim();

  const companyLinkedinUrl =
    existingCompanyLinkedin ||
    `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(
      cleanCompany || companyName
    )}`;

  const recruiterLinkedinUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
    `${cleanCompany || companyName} HR Recruiter Talent Acquisition`
  )}`;

  return {
    recruiterEmail,
    recruiterPhone,
    companyLinkedinUrl,
    recruiterLinkedinUrl,
  };
}

function addBusinessDaysIso(fromDate: Date, days: number): string {
  const result = new Date(fromDate);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return result.toISOString();
}

interface StoreData {
  profile: CandidateProfile;
  jobs: JobListing[];
  applications: ApplicationRecord[];
  notifications: NotificationRecord[];
  syncMeta: SyncMeta;
}

function createInitialStore(): StoreData {
  const nowIso = new Date().toISOString();

  const shantoSkills = [
    'C#',
    '.NET',
    'ASP.NET',
    'JavaScript',
    'React',
    'Next.js',
    'Node.js',
    'Tailwind CSS',
    'HTML',
    'CSS',
    'Python',
    'SQL',
    'SQL Server',
    'MariaDB',
    'MongoDB',
    'Supabase',
    'REST API',
    'ETL',
    'Docker',
    'Git',
    'Linux',
    'Windows Server',
    'Active Directory',
    'TCP/IP',
    'DNS',
    'IT Operations',
    'Application Support',
    'Incident Troubleshooting',
    'Access Management',
    'SIEM',
    'Log Analysis',
    'Incident Triage',
    'Threat Intelligence',
    'Vulnerability Management',
    'B2B Sales',
    'Business Development',
    'Account Management',
    'Client Relationship',
    'CRM',
    'SQL Reporting',
    'Stakeholder Communication',
    'Digital Marketing',
    'Market Research',
    'Query Optimization',
    'Python Automation',
    'Elastic',
    'Wazuh',
    'OAuth',
    'OIDC',
    'LLM-assisted workflows',
  ];

  const defaultResume: ResumeInfo = {
    id: 'res_shanto_pdf_2',
    filename: 'Shah_Istiak_Shanto_Resume_7ca50946.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 398810,
    uploadedAt: nowIso,
    fileUrl: '/assets/aistudio/Shah_Istiak_Shanto_Resume_7ca50946.pdf',
    extractedText:
      'SHAH ISTIAK SHANTO — I find what’s slowing business down, and fix it. Dhaka, Bangladesh (+8801748008483, istiak2426@gmail.com, shahistiakshanto.netlify.app). HOW I WORK: Listen for the pain between editorial/business/infrastructure teams, translate technical findings into plain language for faster decisions, map broken data/manual work/slow reports to clear working fixes. TOOLKIT: Data (SQL Server, MariaDB, SQL reporting, query optimization, ETL, data validation), Automation & Software (Python, C#, JavaScript, ASP.NET, Node.js, REST APIs, Git), Systems (Windows Server, Linux, enterprise application support, user access management), Learning (Elastic/Wazuh log analysis, OAuth/OIDC, LLM-assisted workflows). PROBLEMS SOLVED: Rebuilt slow SQL reports & optimized queries; automated recurring data transformation with Python; validated production data & coordinated fixes; integrated REST APIs & editorial features at bdnews24.com; supported deployment on 400,000+ tablets for Jonoshumari 2022 at Walton Digi-Tech. EXPERIENCE: Enterprise Application Executive at Prothom Alo (Mar 2024 – Present); Junior Software Engineer at bdnews24.com (Jun 2022 – Feb 2024); IT Intern at Walton Digi-Tech Industries Ltd. (Jan 2022 – Jun 2022). EDUCATION: B.Sc. in CSE (BUBT, 2015–2019, CGPA 2.95/4.00); HSC Bangladesh Navy College (2012–2014, GPA 4.80/5.00).',
    extractedSkills: shantoSkills,
  };

  const defaultCvTemplate: CvTemplateInfo = {
    id: 'tpl_shanto_v2',
    filename: 'Shah_Istiak_Shanto_Resume_Template.txt',
    mimeType: 'text/plain',
    uploadedAt: nowIso,
    updatedAt: nowIso,
    templateText: DEFAULT_CV_TEMPLATE_TEXT,
    coverLetterTemplateText: DEFAULT_COVER_LETTER_TEMPLATE_TEXT,
  };

  const profile: CandidateProfile = {
    fullName: 'Shah Istiak Shanto',
    headline:
      "I find what's slowing business down, and fix it · IT Ops, SQL/Python Automation & Software",
    phone: '+8801748008483',
    portfolioUrl: 'https://shahistiakshanto.netlify.app/',
    linkedinUrl: 'https://www.linkedin.com/in/istiak2426',
    githubUrl: 'https://github.com/istiak2426',
    targetQuery:
      'Software Engineer, Frontend, Backend, IT Operations, Application Support, System Engineer, SOC Analyst, Sales, Marketing, Business Development',
    targetLocation: 'Dhaka, Bangladesh',
    includeSalesMarketing: true,
    skills: shantoSkills,
    mustHaveSkills: [],
    minSkillMatchPct: 35,
    salaryCurrency: 'BDT',
    minSalary: 40000,
    maxSalary: null,
    includeUndisclosedSalary: true,
    preferredWorkMode: 'Any',
    autoApplyAfterSync: false,
    maxAutoApplyPerBatch: 5,
    followUpCadenceDays: 2,
    coverNoteTemplate:
      'Dear Hiring Team, I am applying for the "{{jobTitle}}" position at {{company}}. With 5+ years of experience at Prothom Alo and bdnews24.com working with {{matchedSkills}}, SQL/Python workflows, and cross-functional teams, I am excited to contribute. Portfolio: {{portfolioUrl}} | Phone: {{phone}}. Best regards, {{fullName}}.',
    notificationEmail: 'istiak2426@gmail.com',
    notifyOnSubmit: true,
    notifyOnStatusUpdate: true,
    enabledSources: DEFAULT_ENABLED_SOURCES,
    activeResume: defaultResume,
    cvTemplate: defaultCvTemplate,
  };

  return {
    profile,
    jobs: [],
    applications: [],
    notifications: [],
    syncMeta: {
      lastSyncedAt: null,
      liveSourcesQueried: [],
      liveCounts: {},
      totalJobs: 0,
    },
  };
}

function loadStore(): StoreData {
  if (memoryStore) {
    return memoryStore;
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as StoreData;
      if (parsed && parsed.profile && Array.isArray(parsed.jobs)) {
        const fresh = createInitialStore();
        // Migrate old default CV & template seamlessly to latest Shah_Istiak_Shanto_Resume_7ca50946.pdf
        if (
          !parsed.profile.activeResume ||
          parsed.profile.activeResume.id === 'res_shanto_pdf_1' ||
          parsed.profile.activeResume.filename === 'Shah_Istiak_Shanto__4__07c3bc37.pdf'
        ) {
          parsed.profile.activeResume = fresh.profile.activeResume;
          parsed.profile.headline = fresh.profile.headline;
          parsed.profile.skills = Array.from(
            new Set([...(parsed.profile.skills || []), ...fresh.profile.skills])
          );
        }
        if (
          !parsed.profile.cvTemplate ||
          parsed.profile.cvTemplate.id === 'tpl_shanto_default'
        ) {
          parsed.profile.cvTemplate = fresh.profile.cvTemplate;
        }
        if (parsed.profile.includeSalesMarketing === undefined) {
          parsed.profile.includeSalesMarketing = true;
        }
        if (!parsed.profile.followUpCadenceDays) {
          parsed.profile.followUpCadenceDays = 2;
        }
        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch (err) {
    console.error('store.json read error, initializing clean store:', err);
  }
  const initial = createInitialStore();
  memoryStore = initial;
  try {
    fs.mkdirSync(RESUMES_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
  } catch (err) {
    console.error('store.json write failed, keeping in memory:', err);
  }
  return initial;
}

function saveStore(store: StoreData): void {
  memoryStore = store;
  try {
    fs.mkdirSync(RESUMES_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
  } catch (err) {
    console.error('store.json write failed, kept in memory:', err);
  }
}

function evaluateJob(job: JobListing, profile: CandidateProfile): JobEvaluation {
  const userSkillsLower = new Set(profile.skills.map((s) => s.toLowerCase().trim()));
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const reqSkill of job.requiredSkills) {
    if (userSkillsLower.has(reqSkill.toLowerCase().trim())) {
      matchedSkills.push(reqSkill);
    } else {
      missingSkills.push(reqSkill);
    }
  }

  const skillMatchPct =
    job.requiredSkills.length > 0
      ? Math.round((matchedSkills.length / job.requiredSkills.length) * 100)
      : 70;

  const jobSkillsLower = new Set(job.requiredSkills.map((s) => s.toLowerCase().trim()));
  const mustHaveSatisfied =
    profile.mustHaveSkills.length === 0 ||
    profile.mustHaveSkills.some((ms) => jobSkillsLower.has(ms.toLowerCase().trim()));

  let salaryFits = false;
  const reasons: string[] = [];

  if (job.salaryMin === null && job.salaryMax === null) {
    salaryFits = profile.includeUndisclosedSalary;
    reasons.push(
      salaryFits
        ? 'বেতন উল্লেখ না থাকলেও পছন্দের তালিকায় অনুমোদিত'
        : 'বেতন উল্লেখ না থাকায় ফিল্টারে বাদ পড়েছে'
    );
  } else {
    const profileCur = profile.salaryCurrency || 'BDT';
    const jobCur = job.salaryCurrency || 'BDT';
    const rawBottom = job.salaryMin ?? job.salaryMax ?? 0;
    const rawTop = job.salaryMax ?? job.salaryMin ?? 0;

    const convertToProfile = (amount: number) => {
      if (jobCur === profileCur) return amount;
      if (jobCur === 'USD' && profileCur === 'BDT') return Math.round((amount * 120) / 12);
      if (jobCur === 'BDT' && profileCur === 'USD') return Math.round((amount * 12) / 120);
      return amount;
    };

    const jobBottom = convertToProfile(rawBottom);
    const jobTop = convertToProfile(rawTop);
    const overlapsMin = jobTop >= profile.minSalary;
    const overlapsMax = profile.maxSalary === null ? true : jobBottom <= profile.maxSalary;
    salaryFits = overlapsMin && overlapsMax;

    const fmtVal = (val: number) =>
      profileCur === 'BDT'
        ? `৳${val.toLocaleString('en-US')}`
        : `$${Math.round(val / 1000)}k`;

    if (!overlapsMin) {
      reasons.push(
        `সর্বোচ্চ বেতন ${fmtVal(jobTop)} আপনার ${fmtVal(
          profile.minSalary
        )} সর্বনিম্ন সীমার চেয়ে কম`
      );
    } else if (!overlapsMax && profile.maxSalary !== null) {
      reasons.push(
        `শুরুর বেতন ${fmtVal(jobBottom)} আপনার ${fmtVal(
          profile.maxSalary
        )} সর্বোচ্চ সীমার চেয়ে বেশি`
      );
    } else {
      reasons.push(
        `বেতন সামঞ্জস্যপূর্ণ (${fmtVal(jobBottom)}–${fmtVal(jobTop)}${
          profileCur === 'BDT' ? '/মাস' : ''
        })`
      );
    }
  }

  const workModeFits =
    profile.preferredWorkMode === 'Any' || job.workMode === profile.preferredWorkMode;
  if (!workModeFits) {
    reasons.push(
      `কাজের ধরন (${WORK_MODE_BN[job.workMode]}) আপনার পছন্দ (${WORK_MODE_BN[profile.preferredWorkMode]}) থেকে ভিন্ন`
    );
  }

  if (skillMatchPct < profile.minSkillMatchPct) {
    reasons.push(
      `দক্ষতা মিল ${skillMatchPct}% যা ন্যূনতম ${profile.minSkillMatchPct}% সীমার নিচে`
    );
  } else {
    reasons.push(
      `${job.requiredSkills.length || 1}টি প্রয়োজনীয় দক্ষতার মধ্যে ${matchedSkills.length}টি মিলেছে (${skillMatchPct}%)`
    );
  }

  if (!mustHaveSatisfied && profile.mustHaveSkills.length > 0) {
    reasons.push(`আবশ্যক দক্ষতা অনুপস্থিত (${profile.mustHaveSkills.join(' বা ')})`);
  }

  const qualifiesForAutoApply =
    skillMatchPct >= profile.minSkillMatchPct &&
    mustHaveSatisfied &&
    salaryFits &&
    workModeFits;

  return {
    jobId: job.id,
    matchedSkills,
    missingSkills,
    skillMatchPct,
    mustHaveSatisfied,
    salaryFits,
    workModeFits,
    qualifiesForAutoApply,
    reasons,
  };
}

function buildEvaluatedJobs(store: StoreData): EvaluatedJob[] {
  const appByJobId = new Map<string, ApplicationRecord>();
  for (const app of store.applications) {
    appByJobId.set(app.jobId, app);
  }

  return store.jobs.map((job) => {
    const evaluation = evaluateJob(job, store.profile);
    const existingApp = appByJobId.get(job.id);
    return {
      ...job,
      evaluation,
      alreadyApplied: Boolean(existingApp),
      applicationId: existingApp?.id,
      applicationStatus: existingApp?.status,
    };
  });
}

function renderCoverNote(
  template: string,
  job: JobListing,
  matchedSkills: string[],
  profile: CandidateProfile
): string {
  return template
    .replace(/\{\{jobTitle\}\}/g, job.title)
    .replace(/\{\{company\}\}/g, job.company)
    .replace(
      /\{\{matchedSkills\}\}/g,
      matchedSkills.length > 0 ? matchedSkills.join(', ') : profile.skills.slice(0, 4).join(', ')
    )
    .replace(/\{\{fullName\}\}/g, profile.fullName)
    .replace(
      /\{\{portfolioUrl\}\}/g,
      profile.portfolioUrl || 'https://shahistiakshanto.netlify.app/'
    )
    .replace(/\{\{linkedinUrl\}\}/g, profile.linkedinUrl || 'https://www.linkedin.com/in/istiak2426')
    .replace(/\{\{phone\}\}/g, profile.phone || '+8801748008483')
    .replace(/\{\{recruiterNameOrTeam\}\}/g, job.recruiterName || `${job.company} Hiring Team`);
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5500
): Promise<Response | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res;
  } catch {
    return null;
  }
}

async function enrichJobFromUrl(job: JobListing): Promise<Partial<JobListing>> {
  const isLinkedIn = job.applyUrl.includes('linkedin.com/jobs/view');
  const fetchUrl = isLinkedIn
    ? `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.externalId}`
    : job.applyUrl;

  const res = await fetchWithTimeout(
    fetchUrl,
    {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    },
    5500
  );
  if (!res || !res.ok) return {};
  const html = await res.text();
  if (!html) return {};

  const descSection =
    html.match(/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
    html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i)?.[1] ||
    html;

  const plainDesc = cleanMojibake(descSection.replace(/<[^>]+>/g, ' '))
    .replace(/\\u003c[^>]+>/g, ' ')
    .replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const companyLiMatch = html.match(/https:\/\/[a-z0-9-]+\.linkedin\.com\/company\/[^"?\s<]+/i);
  const recruiterCardName =
    html.match(/message-the-recruiter__cta[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ||
    html.match(/base-main-card__title[^>]*>([\s\S]*?)<\/h3>/i)?.[1];
  const recruiterProfileMatch = html.match(
    /https:\/\/[a-z0-9-]+\.linkedin\.com\/in\/[^"?\s<]+/i
  );

  const contacts = extractContactDetails(
    `${plainDesc} ${html.slice(0, 35000)}`,
    job.company,
    companyLiMatch?.[0] || job.companyLinkedinUrl
  );
  const extraSkills = extractSkillsFromText(`${job.title} ${plainDesc}`);
  const sal =
    job.salaryMin || job.salaryMax ? { min: job.salaryMin, max: job.salaryMax } : parseSalaryFromText(plainDesc);

  return {
    description: plainDesc.length > job.description.length ? plainDesc.slice(0, 1800) : job.description,
    requiredSkills: extraSkills.length > 0 ? Array.from(new Set([...job.requiredSkills, ...extraSkills])).slice(0, 10) : job.requiredSkills,
    salaryMin: sal.min,
    salaryMax: sal.max,
    recruiterName: recruiterCardName ? cleanMojibake(recruiterCardName.replace(/<[^>]+>/g, '')) : job.recruiterName,
    recruiterEmail: contacts.recruiterEmail || job.recruiterEmail,
    recruiterPhone: contacts.recruiterPhone || job.recruiterPhone,
    companyLinkedinUrl: contacts.companyLinkedinUrl,
    recruiterLinkedinUrl: recruiterProfileMatch?.[0] || contacts.recruiterLinkedinUrl,
  };
}

async function fetchLinkedInGuestJobs(
  keywords: string,
  location: string,
  includeSalesMarketing: boolean,
  nowIso: string
): Promise<JobListing[]> {
  const baseTerms = keywords
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const queryTerms = Array.from(
    new Set([
      ...baseTerms.slice(0, 4),
      'Software Engineer',
      'Application Support',
      ...(includeSalesMarketing ? ['Sales', 'Marketing'] : []),
    ])
  ).slice(0, 6);

  const rawCards: JobListing[] = [];

  await Promise.all(
    queryTerms.map(async (term) => {
      const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(
        term
      )}&location=${encodeURIComponent(location || 'Dhaka, Bangladesh')}&start=0`;

      const res = await fetchWithTimeout(
        url,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'text/html',
          },
        },
        4500
      );
      if (!res || !res.ok) return;
      const html = await res.text();
      const cards = html.split('<li').slice(1, 10);

      for (const card of cards) {
        const titleMatch = card.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/);
        const companyMatch = card.match(
          /base-search-card__subtitle[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/
        );
        const companyUrlMatch = card.match(
          /href="(https:\/\/[a-z0-9-]+\.linkedin\.com\/company\/[^"?]+)"/i
        );
        const locMatch = card.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/);
        const linkMatch = card.match(/href="(https:\/\/[a-z0-9-]+\.linkedin\.com\/jobs\/view\/[^"?]+)/);
        const salaryMatch = card.match(/job-search-card__salary-info[^>]*>([\s\S]*?)<\/span>/);
        const timeMatch = card.match(/datetime="([^"]+)"/);

        if (!titleMatch || !companyMatch || !linkMatch) continue;

        const title = cleanMojibake(titleMatch[1].replace(/<[^>]+>/g, ''));
        const company = cleanMojibake(companyMatch[1].replace(/<[^>]+>/g, ''));
        const loc = locMatch
          ? cleanMojibake(locMatch[1].replace(/<[^>]+>/g, ''))
          : location || 'Dhaka, Bangladesh';
        const roleCategory = classifyRole(title, term, includeSalesMarketing);
        if (!roleCategory) continue;

        const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${loc}`)
          ? 'Remote'
          : /hybrid/i.test(`${title} ${loc}`)
            ? 'Hybrid'
            : 'On-site';

        if (!isLocationCompatible(loc, location, workMode)) continue;

        const applyUrl = linkMatch[1].trim();
        const idNumMatch = applyUrl.match(/(\d+)(?:\/)?$/);
        const externalId = idNumMatch ? idNumMatch[1] : `${Date.now()}_${rawCards.length}`;
        const sal = salaryMatch
          ? parseSalaryFromText(cleanMojibake(salaryMatch[1]))
          : { min: null, max: null, currency: undefined };

        const roleFallbackSkills =
          roleCategory === 'Sales & Marketing'
            ? ['B2B Sales', 'Business Development', 'Client Relationship', 'Digital Marketing']
            : /devops|system|sre/i.test(title)
              ? ['Linux', 'Docker', 'AWS', 'CI/CD']
              : /support|operations|soc/i.test(title)
                ? ['IT Operations', 'Application Support', 'SQL', 'Incident Troubleshooting']
                : ['JavaScript', 'React', 'Node.js', 'SQL'];

        const skills = extractSkillsFromText(`${title} ${term}`);
        const contacts = extractContactDetails(card, company, companyUrlMatch?.[1]);

        rawCards.push({
          id: `li_live_${externalId}`,
          externalId,
          title,
          company,
          location: loc,
          workMode,
          roleCategory,
          salaryMin: sal.min,
          salaryMax: sal.max,
          salaryCurrency: sal.currency || (/dhaka|bangladesh/i.test(loc) ? 'BDT' : 'USD'),
          requiredSkills: skills.length > 0 ? skills : roleFallbackSkills,
          description: `${company} — ${title} (${loc}) live LinkedIn posting.`,
          applyUrl,
          source: 'LinkedIn Feed',
          easyApply: true,
          postedAt: timeMatch ? new Date(timeMatch[1]).toISOString() : nowIso,
          syncedAt: nowIso,
          companyLinkedinUrl: contacts.companyLinkedinUrl,
          recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
          recruiterEmail: contacts.recruiterEmail,
          recruiterPhone: contacts.recruiterPhone,
        });
      }
    })
  );

  // Deduplicate and enrich top 6 LinkedIn listings for emails, phones, and real descriptions
  const uniqueMap = new Map<string, JobListing>();
  for (const item of rawCards) {
    if (!uniqueMap.has(item.id)) uniqueMap.set(item.id, item);
  }
  const unique = Array.from(uniqueMap.values()).slice(0, 18);

  const enrichedTop = await Promise.all(
    unique.slice(0, 6).map(async (job) => {
      const extra = await enrichJobFromUrl(job);
      return { ...job, ...extra };
    })
  );

  return [...enrichedTop, ...unique.slice(6)];
}

async function fetchBdjobsLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const keywords = [
    'Software',
    'Frontend',
    'Backend',
    'IT Support',
    'System Engineer',
    ...(includeSalesMarketing ? ['Sales', 'Marketing', 'Business Development'] : []),
  ];

  const allItems: JobListing[] = [];

  await Promise.all(
    keywords.map(async (kw) => {
      const url = `https://api.bdjobs.com/Jobs/api/JobSearch/GetJobSearch?keyword=${encodeURIComponent(
        kw
      )}&isPro=1&pg=1`;
      const res = await fetchWithTimeout(
        url,
        {
          headers: {
            Referer: 'https://bdjobs.com/',
            Origin: 'https://bdjobs.com',
            'User-Agent': 'Mozilla/5.0',
          },
        },
        5500
      );
      if (!res || !res.ok) return;

      const data = (await res.json().catch(() => null)) as {
        data?: Array<Record<string, any>>;
        premiumData?: Array<Record<string, any>>;
      } | null;
      if (!data) return;

      const combined = [...(data.data || []), ...(data.premiumData || [])];
      for (const item of combined) {
        const title = cleanMojibake(String(item.jobTitle || ''));
        const company = cleanMojibake(String(item.companyName || 'Bangladesh Employer'));
        const descRaw = cleanMojibake(
          `${item.jobDescription || ''} ${item.eduRec || ''} ${item.jobContext || ''} ${
            item.experience ? `Experience: ${item.experience}` : ''
          }`.replace(/<[^>]+>/g, ' ')
        );
        const roleCategory = classifyRole(title, descRaw, includeSalesMarketing);
        if (!roleCategory) continue;

        const loc = cleanMojibake(String(item.location || 'Dhaka, Bangladesh'));
        const wp = String(item.WorkPlace || '').toLowerCase();
        const workMode: Exclude<WorkMode, 'Any'> = wp.includes('remote')
          ? 'Remote'
          : wp.includes('hybrid')
            ? 'Hybrid'
            : 'On-site';

        if (!isLocationCompatible(loc, targetLocation, workMode)) continue;

        const sal = parseSalaryFromText(`${item.Salary || ''} ${descRaw}`);
        const skills = extractSkillsFromText(`${title} ${descRaw}`);
        const fallbackSkills =
          roleCategory === 'Sales & Marketing'
            ? ['B2B Sales', 'Business Development', 'Client Relationship', 'Stakeholder Communication']
            : ['IT Operations', 'Application Support', 'SQL', 'REST API'];

        const contacts = extractContactDetails(`${descRaw} ${item.jobContext || ''}`, company);

        allItems.push({
          id: `bdjobs_live_${item.Jobid}`,
          externalId: String(item.Jobid),
          title,
          company,
          location: loc,
          workMode,
          roleCategory,
          salaryMin: sal.min,
          salaryMax: sal.max,
          salaryCurrency: sal.currency || 'BDT',
          requiredSkills: skills.length > 0 ? skills.slice(0, 8) : fallbackSkills,
          description: descRaw.slice(0, 600) || `${company} — ${title} (${loc})`,
          applyUrl: `https://bdjobs.com/h/details/${item.Jobid}`,
          source: 'Bdjobs Live',
          easyApply: Boolean(item.OnlineJob),
          postedAt: item.publishDate ? new Date(item.publishDate).toISOString() : nowIso,
          syncedAt: nowIso,
          recruiterEmail: contacts.recruiterEmail,
          recruiterPhone: contacts.recruiterPhone,
          companyLinkedinUrl: contacts.companyLinkedinUrl,
          recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
        });
      }
    })
  );

  const uniqueMap = new Map<string, JobListing>();
  for (const job of allItems) {
    if (!uniqueMap.has(job.id)) uniqueMap.set(job.id, job);
  }
  return Array.from(uniqueMap.values()).slice(0, 28);
}

async function fetchNextjobzLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  try {
    const pages = ['https://nextjobz.com.bd/jobs'];
    const discoveredPaths = new Set<string>();

    await Promise.all(
      pages.map(async (pageUrl) => {
        const res = await fetchWithTimeout(
          pageUrl,
          { headers: { 'User-Agent': 'Mozilla/5.0' } },
          5500
        );
        if (!res || !res.ok) return;
        const html = await res.text();
        const matches = [...html.matchAll(/\/jobs\/([a-z0-9-]+-IJOB\d+)/gi)];
        for (const m of matches) {
          discoveredPaths.add(m[0]);
        }
      })
    );

    const candidatePaths = Array.from(discoveredPaths).filter((relPath) => {
      const slugTitle = relPath
        .replace(/^\/jobs\//i, '')
        .replace(/-IJOB\d+$/i, '')
        .replace(/-/g, ' ');
      return classifyRole(slugTitle, '', includeSalesMarketing) !== null;
    });

    const parsed: JobListing[] = [];
    await Promise.all(
      candidatePaths.slice(0, 10).map(async (relPath) => {
        const fullUrl = `https://nextjobz.com.bd${relPath}`;
        const res = await fetchWithTimeout(
          fullUrl,
          { headers: { 'User-Agent': 'Mozilla/5.0' } },
          5500
        );
        if (!res || !res.ok) return;
        const html = await res.text();

        const ldMatch = html.match(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/i
        );
        let ld: Record<string, any> | null = null;
        if (ldMatch) {
          try {
            ld = JSON.parse(ldMatch[1]);
          } catch {
            ld = null;
          }
        }

        const fallbackTitle = cleanMojibake(
          html.match(/<title>([^<]+)<\/title>/i)?.[1]?.split(' at ')?.[0] ||
            relPath.replace(/^\/jobs\//, '').replace(/-IJOB\d+$/, '').replace(/-/g, ' ')
        );
        const title = cleanMojibake(String(ld?.title || fallbackTitle));
        const company = cleanMojibake(
          String(
            ld?.hiringOrganization?.name ||
              html.match(/<title>[^<]+ at ([^–|-]+)/i)?.[1] ||
              'Nextjobz Employer'
          )
        );
        const loc = cleanMojibake(
          String(
            ld?.jobLocation?.address?.addressLocality ||
              ld?.jobLocation?.address?.addressRegion ||
              'Dhaka, Bangladesh'
          )
        );
        const plainDesc = cleanMojibake(
          String(ld?.description || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
        );

        const roleCategory = classifyRole(title, plainDesc, includeSalesMarketing);
        if (!roleCategory) return;

        const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${loc}`)
          ? 'Remote'
          : /hybrid/i.test(`${title} ${plainDesc}`)
            ? 'Hybrid'
            : 'On-site';

        if (!isLocationCompatible(`${loc} ${title}`, targetLocation, workMode)) return;

        const sal = parseSalaryFromText(plainDesc);
        const skills = extractSkillsFromText(`${title} ${plainDesc}`);
        const fallbackSkills =
          roleCategory === 'Sales & Marketing'
            ? ['Digital Marketing', 'B2B Sales', 'Social Media Marketing', 'Client Relationship']
            : ['IT Operations', 'JavaScript', 'SQL', 'REST API'];

        const contacts = extractContactDetails(plainDesc, company);
        const ijobId = relPath.match(/IJOB\d+/i)?.[0] || relPath;

        parsed.push({
          id: `nextjobz_${ijobId}`,
          externalId: ijobId,
          title,
          company,
          location: loc.includes('Bangladesh') ? loc : `${loc}, Bangladesh`,
          workMode,
          roleCategory,
          salaryMin: sal.min,
          salaryMax: sal.max,
          salaryCurrency: sal.currency || 'BDT',
          requiredSkills: skills.length > 0 ? skills.slice(0, 8) : fallbackSkills,
          description: plainDesc.slice(0, 700) || `${company} — ${title}`,
          applyUrl: fullUrl,
          source: 'Nextjobz BD',
          easyApply: true,
          postedAt: ld?.datePosted ? new Date(ld.datePosted).toISOString() : nowIso,
          syncedAt: nowIso,
          recruiterEmail: contacts.recruiterEmail,
          recruiterPhone: contacts.recruiterPhone,
          companyLinkedinUrl: contacts.companyLinkedinUrl,
          recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
        });
      })
    );

    return parsed;
  } catch {
    return [];
  }
}

async function fetchRemotiveLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const categories = [
    'software-development',
    'information-technology',
    'devops',
    ...(includeSalesMarketing ? ['marketing', 'sales', 'business-development'] : []),
  ];

  const all: JobListing[] = [];

  await Promise.all(
    categories.map(async (cat) => {
      const url = `https://remotive.com/api/remote-jobs?category=${cat}&limit=16`;
      const res = await fetchWithTimeout(url, {}, 5000);
      if (!res || !res.ok) return;

      const data = (await res.json().catch(() => null)) as {
        jobs?: Array<Record<string, any>>;
      } | null;
      if (!data || !Array.isArray(data.jobs)) return;

      for (const item of data.jobs) {
        const title = cleanMojibake(String(item.title || ''));
        const company = cleanMojibake(String(item.company_name || 'Remote Employer'));
        const loc = cleanMojibake(String(item.candidate_required_location || 'Remote'));
        const roleCategory = classifyRole(title, '', includeSalesMarketing);
        if (!roleCategory) continue;
        if (!isLocationCompatible(`${loc} ${title}`, targetLocation, 'Remote')) continue;

        const plainDesc = cleanMojibake(String(item.description || '').replace(/<[^>]+>/g, ' '));
        const sal = parseSalaryFromText(`${item.salary || ''} ${plainDesc}`);
        const skills = extractSkillsFromText(
          `${title} ${plainDesc} ${(item.tags || []).join(' ')}`
        );
        const contacts = extractContactDetails(plainDesc, company);
        const fallbackSkills =
          roleCategory === 'Sales & Marketing'
            ? ['B2B Sales', 'Digital Marketing', 'Lead Generation', 'CRM']
            : ['TypeScript', 'React', 'Node.js', 'Docker'];

        all.push({
          id: `remotive_${item.id}`,
          externalId: String(item.id),
          title,
          company,
          location: loc || 'Worldwide Remote',
          workMode: 'Remote',
          roleCategory,
          salaryMin: sal.min,
          salaryMax: sal.max,
          salaryCurrency: sal.currency || 'USD',
          requiredSkills: skills.length > 0 ? skills.slice(0, 8) : fallbackSkills,
          description: plainDesc.slice(0, 600),
          applyUrl: String(item.url || 'https://remotive.com'),
          source: 'Remotive Live',
          easyApply: false,
          postedAt: item.publication_date
            ? new Date(item.publication_date).toISOString()
            : nowIso,
          syncedAt: nowIso,
          recruiterEmail: contacts.recruiterEmail,
          recruiterPhone: contacts.recruiterPhone,
          companyLinkedinUrl: contacts.companyLinkedinUrl,
          recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
        });
      }
    })
  );

  const unique = new Map<string, JobListing>();
  for (const j of all) {
    if (!unique.has(j.id)) unique.set(j.id, j);
  }
  return Array.from(unique.values()).slice(0, 18);
}

async function fetchRemoteOkLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const res = await fetchWithTimeout(
    'https://remoteok.com/api',
    { headers: { 'User-Agent': 'Mozilla/5.0' } },
    5000
  );
  if (!res || !res.ok) return [];
  const data = (await res.json().catch(() => null)) as Array<Record<string, any>> | null;
  if (!Array.isArray(data)) return [];

  const parsed: JobListing[] = [];
  for (const item of data.slice(1)) {
    const title = cleanMojibake(String(item.position || ''));
    const company = cleanMojibake(String(item.company || 'Remote Partner'));
    const loc = cleanMojibake(String(item.location || 'Worldwide Remote'));
    const roleCategory = classifyRole(title, '', includeSalesMarketing);
    if (!roleCategory) continue;
    if (!isLocationCompatible(`${loc} ${title}`, targetLocation, 'Remote')) continue;

    const plainDesc = cleanMojibake(String(item.description || '').replace(/<[^>]+>/g, ' '));
    const rawMin = typeof item.salary_min === 'number' && item.salary_min > 0 ? item.salary_min : null;
    const rawMax = typeof item.salary_max === 'number' && item.salary_max > 0 ? item.salary_max : rawMin;
    const parsedSal = rawMin ? { min: rawMin, max: rawMax } : parseSalaryFromText(plainDesc);
    const tags = Array.isArray(item.tags) ? item.tags.join(' ') : '';
    const skills = extractSkillsFromText(`${title} ${tags} ${plainDesc}`);
    const contacts = extractContactDetails(plainDesc, company);

    parsed.push({
      id: `remoteok_${item.id}`,
      externalId: String(item.id),
      title,
      company,
      location: loc || 'Worldwide Remote',
      workMode: 'Remote',
      roleCategory,
      salaryMin: parsedSal.min,
      salaryMax: parsedSal.max,
      salaryCurrency: 'USD',
      requiredSkills:
        skills.length > 0
          ? skills.slice(0, 8)
          : roleCategory === 'Sales & Marketing'
            ? ['B2B Sales', 'Digital Marketing']
            : ['TypeScript', 'Docker'],
      description: plainDesc.slice(0, 600),
      applyUrl: String(item.apply_url || item.url || 'https://remoteok.com'),
      source: 'RemoteOK Live',
      easyApply: false,
      postedAt: item.date ? new Date(item.date).toISOString() : nowIso,
      syncedAt: nowIso,
      recruiterEmail: contacts.recruiterEmail,
      recruiterPhone: contacts.recruiterPhone,
      companyLinkedinUrl: contacts.companyLinkedinUrl,
      recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
    });
  }
  return parsed.slice(0, 12);
}

async function fetchJobicyLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const industries = ['dev', ...(includeSalesMarketing ? ['marketing', 'sales'] : [])];
  const parsed: JobListing[] = [];

  await Promise.all(
    industries.map(async (ind) => {
      const res = await fetchWithTimeout(
        `https://jobicy.com/api/v2/remote-jobs?count=20&industry=${ind}`,
        { headers: { 'User-Agent': 'Mozilla/5.0' } },
        5000
      );
      if (!res || !res.ok) return;
      const data = (await res.json().catch(() => null)) as {
        jobs?: Array<Record<string, any>>;
      } | null;
      if (!data || !Array.isArray(data.jobs)) return;

      for (const item of data.jobs) {
        const title = cleanMojibake(String(item.jobTitle || ''));
        const company = cleanMojibake(String(item.companyName || 'Global Team'));
        const loc = cleanMojibake(String(item.jobGeo || 'Anywhere (Remote)'));
        const roleCategory = classifyRole(title, '', includeSalesMarketing);
        if (!roleCategory) continue;
        if (!isLocationCompatible(`${loc} ${title}`, targetLocation, 'Remote')) continue;

        const plainDesc = cleanMojibake(
          String(item.jobDescription || item.jobExcerpt || '').replace(/<[^>]+>/g, ' ')
        );
        const salMin = typeof item.salaryMin === 'number' && item.salaryMin > 0 ? item.salaryMin : null;
        const salMax = typeof item.salaryMax === 'number' && item.salaryMax > 0 ? item.salaryMax : salMin;
        const skills = extractSkillsFromText(`${title} ${plainDesc}`);
        const contacts = extractContactDetails(plainDesc, company);

        parsed.push({
          id: `jobicy_${item.id}`,
          externalId: String(item.id),
          title,
          company,
          location: loc,
          workMode: 'Remote',
          roleCategory,
          salaryMin: salMin,
          salaryMax: salMax,
          salaryCurrency: String(item.salaryCurrency || 'USD'),
          requiredSkills:
            skills.length > 0
              ? skills.slice(0, 8)
              : roleCategory === 'Sales & Marketing'
                ? ['B2B Sales', 'Marketing', 'CRM']
                : ['TypeScript', 'React', 'CI/CD'],
          description: plainDesc.slice(0, 600),
          applyUrl: String(item.url || 'https://jobicy.com'),
          source: 'Jobicy Live',
          easyApply: false,
          postedAt: item.pubDate ? new Date(item.pubDate).toISOString() : nowIso,
          syncedAt: nowIso,
          recruiterEmail: contacts.recruiterEmail,
          recruiterPhone: contacts.recruiterPhone,
          companyLinkedinUrl: contacts.companyLinkedinUrl,
          recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
        });
      }
    })
  );

  const unique = new Map<string, JobListing>();
  for (const j of parsed) {
    if (!unique.has(j.id)) unique.set(j.id, j);
  }
  return Array.from(unique.values()).slice(0, 14);
}

async function fetchHimalayasLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const res = await fetchWithTimeout(
    'https://himalayas.app/jobs/api?limit=50',
    { headers: { 'User-Agent': 'Mozilla/5.0' } },
    5000
  );
  if (!res || !res.ok) return [];
  const data = (await res.json().catch(() => null)) as {
    jobs?: Array<Record<string, any>>;
  } | null;
  if (!data || !Array.isArray(data.jobs)) return [];

  const parsed: JobListing[] = [];
  for (let idx = 0; idx < data.jobs.length; idx++) {
    const item = data.jobs[idx];
    const title = cleanMojibake(String(item.title || ''));
    const company = cleanMojibake(String(item.companyName || 'Remote Tech'));
    const locList =
      Array.isArray(item.locationRestrictions) && item.locationRestrictions.length > 0
        ? cleanMojibake(item.locationRestrictions.join(', '))
        : 'Global Remote';

    const roleCategory = classifyRole(title, '', includeSalesMarketing);
    if (!roleCategory) continue;
    if (!isLocationCompatible(`${locList} ${title}`, targetLocation, 'Remote')) continue;

    const plainDesc = cleanMojibake(
      String(item.description || item.excerpt || '').replace(/<[^>]+>/g, ' ')
    );
    const salMin = typeof item.minSalary === 'number' && item.minSalary > 0 ? item.minSalary : null;
    const salMax = typeof item.maxSalary === 'number' && item.maxSalary > 0 ? item.maxSalary : salMin;
    const skills = extractSkillsFromText(
      `${title} ${plainDesc} ${(item.categories || []).join(' ')}`
    );
    const contacts = extractContactDetails(plainDesc, company);

    parsed.push({
      id: `himalayas_${idx}_${Buffer.from(String(item.guid || title))
        .toString('base64')
        .slice(0, 10)}`,
      externalId: String(item.guid || idx),
      title,
      company,
      location: locList,
      workMode: 'Remote',
      roleCategory,
      salaryMin: salMin,
      salaryMax: salMax,
      salaryCurrency: String(item.currency || 'USD'),
      requiredSkills:
        skills.length > 0
          ? skills.slice(0, 8)
          : roleCategory === 'Sales & Marketing'
            ? ['B2B Sales', 'Account Management']
            : ['TypeScript', 'Node.js'],
      description: plainDesc.slice(0, 600),
      applyUrl: String(item.applicationLink || item.guid || 'https://himalayas.app'),
      source: 'Himalayas Live',
      easyApply: false,
      postedAt:
        typeof item.pubDate === 'number'
          ? new Date(item.pubDate * 1000).toISOString()
          : nowIso,
      syncedAt: nowIso,
      recruiterEmail: contacts.recruiterEmail,
      recruiterPhone: contacts.recruiterPhone,
      companyLinkedinUrl: contacts.companyLinkedinUrl,
      recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
    });
  }

  return parsed.slice(0, 12);
}

async function fetchArbeitnowLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const res = await fetchWithTimeout(
    'https://www.arbeitnow.com/api/job-board-api',
    { headers: { 'User-Agent': 'Mozilla/5.0' } },
    5000
  );
  if (!res || !res.ok) return [];
  const data = (await res.json().catch(() => null)) as {
    data?: Array<Record<string, any>>;
  } | null;
  if (!data || !Array.isArray(data.data)) return [];

  const parsed: JobListing[] = [];
  for (const item of data.data) {
    const title = cleanMojibake(String(item.title || ''));
    const company = cleanMojibake(String(item.company_name || 'Tech Company'));
    const loc = cleanMojibake(String(item.location || (item.remote ? 'Remote' : 'Europe')));
    const workMode: Exclude<WorkMode, 'Any'> = item.remote ? 'Remote' : 'Hybrid';
    const roleCategory = classifyRole(title, '', includeSalesMarketing);
    if (!roleCategory) continue;
    if (!isLocationCompatible(`${loc} ${title}`, targetLocation, workMode)) continue;

    const plainDesc = cleanMojibake(String(item.description || '').replace(/<[^>]+>/g, ' '));
    const sal = parseSalaryFromText(plainDesc);
    const skills = extractSkillsFromText(`${title} ${plainDesc}`);
    const contacts = extractContactDetails(plainDesc, company);

    parsed.push({
      id: `arbeitnow_${item.slug}`,
      externalId: String(item.slug),
      title,
      company,
      location: loc,
      workMode,
      roleCategory,
      salaryMin: sal.min,
      salaryMax: sal.max,
      salaryCurrency: sal.currency || 'USD',
      requiredSkills: skills.length > 0 ? skills.slice(0, 8) : ['TypeScript', 'Docker', 'Linux'],
      description: plainDesc.slice(0, 600),
      applyUrl: String(item.url || 'https://www.arbeitnow.com'),
      source: 'Arbeitnow Live',
      easyApply: false,
      postedAt:
        typeof item.created_at === 'number'
          ? new Date(item.created_at * 1000).toISOString()
          : nowIso,
      syncedAt: nowIso,
      recruiterEmail: contacts.recruiterEmail,
      recruiterPhone: contacts.recruiterPhone,
      companyLinkedinUrl: contacts.companyLinkedinUrl,
      recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
    });
  }

  return parsed.slice(0, 10);
}

async function fetchWeWorkRemotelyLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const feeds = [
    'https://weworkremotely.com/categories/remote-programming-jobs.rss',
    'https://weworkremotely.com/categories/remote-devops-sysadmin-jobs.rss',
    ...(includeSalesMarketing
      ? ['https://weworkremotely.com/categories/remote-sales-and-marketing-jobs.rss']
      : []),
  ];

  const results = await Promise.all(
    feeds.map(async (feedUrl) => {
      const res = await fetchWithTimeout(
        feedUrl,
        { headers: { 'User-Agent': 'Mozilla/5.0' } },
        5000
      );
      if (!res || !res.ok) return [];
      const xml = await res.text();
      const items = xml.split('<item>').slice(1, 10);
      const parsed: JobListing[] = [];

      for (const rawItem of items) {
        const titleRaw = cleanMojibake(
          rawItem.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1] || ''
        );
        const link = rawItem.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() || '';
        const pubDate = rawItem.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]?.trim() || '';
        const region = cleanMojibake(
          rawItem.match(/<region>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/region>/)?.[1] ||
            'Anywhere (Remote)'
        );
        const descRaw = rawItem.match(
          /<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/
        )?.[1] || '';

        const plainDesc = cleanMojibake(descRaw.replace(/<[^>]+>/g, ' '));
        if (!titleRaw || !link) continue;

        const colonIdx = titleRaw.indexOf(':');
        const company = colonIdx > 0 ? titleRaw.slice(0, colonIdx).trim() : 'WWR Partner';
        const title = colonIdx > 0 ? titleRaw.slice(colonIdx + 1).trim() : titleRaw;

        const roleCategory = classifyRole(title, '', includeSalesMarketing);
        if (!roleCategory) continue;
        if (!isLocationCompatible(region, targetLocation, 'Remote')) continue;

        const sal = parseSalaryFromText(`${title} ${plainDesc}`);
        const skills = extractSkillsFromText(`${title} ${plainDesc}`);
        const contacts = extractContactDetails(plainDesc, company);
        const slugId = link.split('/').filter(Boolean).pop() || `${Date.now()}_${parsed.length}`;

        parsed.push({
          id: `wwr_${slugId.slice(0, 48)}`,
          externalId: slugId,
          title,
          company,
          location: region || 'Anywhere (Remote)',
          workMode: 'Remote',
          roleCategory,
          salaryMin: sal.min,
          salaryMax: sal.max,
          salaryCurrency: sal.currency || 'USD',
          requiredSkills:
            skills.length > 0
              ? skills.slice(0, 8)
              : roleCategory === 'Sales & Marketing'
                ? ['B2B Sales', 'Digital Marketing']
                : ['TypeScript', 'Linux', 'CI/CD'],
          description: plainDesc.slice(0, 600),
          applyUrl: link,
          source: 'WeWorkRemotely Live',
          easyApply: false,
          postedAt: pubDate ? new Date(pubDate).toISOString() : nowIso,
          syncedAt: nowIso,
          recruiterEmail: contacts.recruiterEmail,
          recruiterPhone: contacts.recruiterPhone,
          companyLinkedinUrl: contacts.companyLinkedinUrl,
          recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
        });
      }
      return parsed;
    })
  );

  return results.flat().slice(0, 12);
}

async function syncAllLiveJobs(
  store: StoreData,
  opts?: {
    query?: string;
    location?: string;
    sources?: JobSource[];
    includeSalesMarketing?: boolean;
  }
): Promise<StoreData> {
  const keywords = String(opts?.query ?? store.profile.targetQuery);
  const location = String(opts?.location ?? store.profile.targetLocation ?? 'Dhaka, Bangladesh');
  const includeSalesMarketing =
    opts?.includeSalesMarketing ?? store.profile.includeSalesMarketing ?? true;

  const requestedSources: JobSource[] =
    Array.isArray(opts?.sources) && opts.sources.length > 0
      ? opts.sources
      : store.profile.enabledSources?.length
        ? store.profile.enabledSources
        : DEFAULT_ENABLED_SOURCES;

  const enabledSet = new Set<JobSource>(requestedSources);
  const nowIso = new Date().toISOString();

  const [
    linkedInLive,
    bdjobsLive,
    nextjobzLive,
    remotiveLive,
    remoteOkLive,
    jobicyLive,
    himalayasLive,
    arbeitnowLive,
    wwrLive,
  ] = await Promise.all([
    enabledSet.has('LinkedIn Feed')
      ? fetchLinkedInGuestJobs(keywords, location, includeSalesMarketing, nowIso)
      : Promise.resolve([]),
    enabledSet.has('Bdjobs Live')
      ? fetchBdjobsLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
    enabledSet.has('Nextjobz BD')
      ? fetchNextjobzLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
    enabledSet.has('Remotive Live')
      ? fetchRemotiveLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
    enabledSet.has('RemoteOK Live')
      ? fetchRemoteOkLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
    enabledSet.has('Jobicy Live')
      ? fetchJobicyLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
    enabledSet.has('Himalayas Live')
      ? fetchHimalayasLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
    enabledSet.has('Arbeitnow Live')
      ? fetchArbeitnowLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
    enabledSet.has('WeWorkRemotely Live')
      ? fetchWeWorkRemotelyLiveJobs(includeSalesMarketing, location, nowIso)
      : Promise.resolve([]),
  ]);

  const importedJobs = store.jobs.filter((j) => j.source === 'Imported URL');
  const mergedMap = new Map<string, JobListing>();

  for (const j of bdjobsLive) mergedMap.set(j.id, j);
  for (const j of linkedInLive) mergedMap.set(j.id, j);
  for (const j of nextjobzLive) mergedMap.set(j.id, j);
  for (const j of remotiveLive) mergedMap.set(j.id, j);
  for (const j of remoteOkLive) mergedMap.set(j.id, j);
  for (const j of jobicyLive) mergedMap.set(j.id, j);
  for (const j of himalayasLive) mergedMap.set(j.id, j);
  for (const j of arbeitnowLive) mergedMap.set(j.id, j);
  for (const j of wwrLive) mergedMap.set(j.id, j);
  for (const j of importedJobs) mergedMap.set(j.id, j);

  const mergedJobs = Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime()
  );

  const liveCounts: Record<string, number> = {};
  for (const j of mergedJobs) {
    liveCounts[j.source] = (liveCounts[j.source] || 0) + 1;
  }

  store.profile.enabledSources = requestedSources;
  store.profile.includeSalesMarketing = includeSalesMarketing;
  store.jobs = mergedJobs;
  store.syncMeta = {
    lastSyncedAt: nowIso,
    liveSourcesQueried: requestedSources,
    liveCounts,
    totalJobs: mergedJobs.length,
  };

  saveStore(store);
  return store;
}

export function createApiApp(): express.Express {
  const app = express();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/bootstrap', async (_req, res) => {
    const store = loadStore();
    if (store.jobs.length === 0 && !store.syncMeta.lastSyncedAt) {
      await syncAllLiveJobs(store);
    }
    res.json({
      profile: store.profile,
      jobs: buildEvaluatedJobs(store),
      applications: store.applications,
      notifications: store.notifications,
      syncMeta: store.syncMeta,
    });
  });

  app.put('/api/profile', (req, res) => {
    const store = loadStore();
    const patch = req.body as Partial<CandidateProfile>;

    store.profile = {
      ...store.profile,
      ...patch,
      skills: Array.isArray(patch.skills)
        ? Array.from(new Set(patch.skills.map((s) => s.trim()).filter(Boolean)))
        : store.profile.skills,
      mustHaveSkills: Array.isArray(patch.mustHaveSkills)
        ? Array.from(new Set(patch.mustHaveSkills.map((s) => s.trim()).filter(Boolean)))
        : store.profile.mustHaveSkills,
      minSalary:
        typeof patch.minSalary === 'number'
          ? Math.max(0, patch.minSalary)
          : store.profile.minSalary,
      maxSalary:
        patch.maxSalary === null
          ? null
          : typeof patch.maxSalary === 'number'
            ? Math.max(patch.minSalary ?? store.profile.minSalary, patch.maxSalary)
            : store.profile.maxSalary,
      minSkillMatchPct:
        typeof patch.minSkillMatchPct === 'number'
          ? Math.min(100, Math.max(0, patch.minSkillMatchPct))
          : store.profile.minSkillMatchPct,
      maxAutoApplyPerBatch:
        typeof patch.maxAutoApplyPerBatch === 'number'
          ? Math.min(25, Math.max(1, patch.maxAutoApplyPerBatch))
          : store.profile.maxAutoApplyPerBatch,
      followUpCadenceDays:
        typeof patch.followUpCadenceDays === 'number'
          ? Math.min(14, Math.max(1, patch.followUpCadenceDays))
          : store.profile.followUpCadenceDays || 2,
      cvTemplate: patch.cvTemplate
        ? {
            ...(store.profile.cvTemplate || createInitialStore().profile.cvTemplate!),
            ...patch.cvTemplate,
            updatedAt: new Date().toISOString(),
          }
        : store.profile.cvTemplate,
    };

    saveStore(store);
    res.json({
      profile: store.profile,
      jobs: buildEvaluatedJobs(store),
    });
  });

  app.post('/api/resume/upload', upload.single('resume'), (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'কোনো রিজিউমি ফাইল পাওয়া যায়নি।' });
        return;
      }

      const store = loadStore();
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const diskName = `${Date.now()}_${safeName}`;
      memoryResumes.set(diskName, {
        buffer: file.buffer,
        mimeType: file.mimetype || 'application/octet-stream',
      });

      try {
        fs.mkdirSync(RESUMES_DIR, { recursive: true });
        fs.writeFileSync(path.join(RESUMES_DIR, diskName), file.buffer);
      } catch (err) {
        console.error('Disk write skipped, stored in memory:', err);
      }

      const extractedText = extractResumeText(
        file.buffer,
        file.originalname,
        file.mimetype
      );
      const extractedSkills = extractSkillsFromText(extractedText);

      const resumeInfo: ResumeInfo = {
        id: `res_${Date.now()}`,
        filename: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
        extractedText: extractedText.slice(0, 6000),
        extractedSkills,
        fileUrl: `/api/resumes/${encodeURIComponent(diskName)}`,
      };

      store.profile.activeResume = resumeInfo;

      if (req.body?.mergeSkills === 'true' && extractedSkills.length > 0) {
        const merged = new Set([...store.profile.skills, ...extractedSkills]);
        store.profile.skills = Array.from(merged);
      }

      saveStore(store);
      res.json({
        resume: resumeInfo,
        profile: store.profile,
        jobs: buildEvaluatedJobs(store),
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'আপলোড করা রিজিউমি বিশ্লেষণ করতে ব্যর্থ হয়েছে।',
      });
    }
  });

  app.post('/api/template/upload', upload.single('template'), (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'কোনো CV বা কভার লেটার টেমপ্লেট ফাইল পাওয়া যায়নি।' });
        return;
      }

      const store = loadStore();
      const extractedText = extractResumeText(
        file.buffer,
        file.originalname,
        file.mimetype
      );

      if (!extractedText || extractedText.length < 20) {
        res.status(400).json({
          error:
            'আপলোড করা ফাইল থেকে পড়ার মতো টেক্সট পাওয়া যায়নি। অনুগ্রহ করে PDF, DOCX, TXT বা MD টেমপ্লেট ব্যবহার করুন।',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const existingCover =
        store.profile.cvTemplate?.coverLetterTemplateText ||
        DEFAULT_COVER_LETTER_TEMPLATE_TEXT;

      const templateInfo: CvTemplateInfo = {
        id: `tpl_${Date.now()}`,
        filename: file.originalname,
        mimeType: file.mimetype || 'text/plain',
        uploadedAt: nowIso,
        updatedAt: nowIso,
        templateText: extractedText.slice(0, 12000),
        coverLetterTemplateText: existingCover,
      };

      store.profile.cvTemplate = templateInfo;
      saveStore(store);

      res.json({
        template: templateInfo,
        profile: store.profile,
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'CV টেমপ্লেট আপলোড করতে ব্যর্থ হয়েছে।',
      });
    }
  });

  app.get('/api/resumes/:filename', (req, res) => {
    const safeFile = path.basename(req.params.filename);
    const fullPath = path.join(RESUMES_DIR, safeFile);
    if (fs.existsSync(fullPath)) {
      res.sendFile(fullPath);
      return;
    }
    const cached = memoryResumes.get(safeFile);
    if (cached) {
      res.type(cached.mimeType).send(cached.buffer);
      return;
    }
    res.status(404).send('রিজিউমি ফাইল পাওয়া যায়নি।');
  });

  app.post('/api/jobs/sync', async (req, res) => {
    const store = loadStore();
    await syncAllLiveJobs(store, {
      query: req.body?.query,
      location: req.body?.location,
      sources: req.body?.sources,
      includeSalesMarketing: req.body?.includeSalesMarketing,
    });

    res.json({
      jobs: buildEvaluatedJobs(store),
      syncMeta: store.syncMeta,
      profile: store.profile,
    });
  });

  app.post('/api/jobs/import', async (req, res) => {
    const store = loadStore();
    const {
      applyUrl,
      title,
      company,
      location,
      workMode,
      salaryMin,
      salaryMax,
      skillsText,
      description,
      recruiterEmail,
      recruiterPhone,
      companyLinkedinUrl,
    } = req.body as Record<string, any>;

    if (!applyUrl || !title || !company) {
      res.status(400).json({ error: 'চাকরির লিংক, পদের নাম এবং প্রতিষ্ঠান আবশ্যক।' });
      return;
    }

    const nowIso = new Date().toISOString();
    const parsedFromDesc = extractSkillsFromText(
      `${title} ${description || ''} ${skillsText || ''}`
    );
    const manualSkills = String(skillsText || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const requiredSkills = Array.from(new Set([...manualSkills, ...parsedFromDesc]));
    const contacts = extractContactDetails(
      `${description || ''} ${recruiterEmail || ''} ${recruiterPhone || ''}`,
      String(company),
      companyLinkedinUrl ? String(companyLinkedinUrl).trim() : undefined
    );

    const roleCategory =
      classifyRole(String(title), String(description || ''), true) || 'Tech';

    const newJob: JobListing = {
      id: `imported_${Date.now()}`,
      externalId: String(Date.now()),
      title: String(title).trim(),
      company: String(company).trim(),
      location: String(location || 'Dhaka, Bangladesh').trim(),
      workMode:
        workMode === 'Remote' || workMode === 'Hybrid' || workMode === 'On-site'
          ? workMode
          : 'Hybrid',
      roleCategory,
      salaryMin: salaryMin ? Number(salaryMin) : null,
      salaryMax: salaryMax ? Number(salaryMax) : null,
      salaryCurrency: store.profile.salaryCurrency || 'BDT',
      requiredSkills: requiredSkills.length > 0 ? requiredSkills : ['JavaScript', 'SQL'],
      description: String(
        description || `Imported role: ${title} at ${company}`
      ).trim(),
      applyUrl: String(applyUrl).trim(),
      source: 'Imported URL',
      easyApply: true,
      postedAt: nowIso,
      syncedAt: nowIso,
      recruiterEmail: recruiterEmail ? String(recruiterEmail).trim() : contacts.recruiterEmail,
      recruiterPhone: recruiterPhone ? String(recruiterPhone).trim() : contacts.recruiterPhone,
      companyLinkedinUrl: contacts.companyLinkedinUrl,
      recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
    };

    store.jobs = [newJob, ...store.jobs];
    store.syncMeta.totalJobs = store.jobs.length;
    saveStore(store);

    res.json({
      jobs: buildEvaluatedJobs(store),
      syncMeta: store.syncMeta,
    });
  });

  app.post('/api/applications/enrich', async (req, res) => {
    try {
      const store = loadStore();
      const { applicationId, jobId } = req.body as {
        applicationId?: string;
        jobId?: string;
      };

      const targetApp = applicationId
        ? store.applications.find((a) => a.id === applicationId)
        : undefined;
      const resolvedJobId = jobId || targetApp?.jobId;
      const targetJob = store.jobs.find((j) => j.id === resolvedJobId);

      if (!targetJob && !targetApp) {
        res.status(404).json({ error: 'চাকরি বা আবেদনটি খুঁজে পাওয়া যায়নি।' });
        return;
      }

      const syntheticJob: JobListing = targetJob || {
        id: targetApp!.jobId,
        externalId: targetApp!.jobId,
        title: targetApp!.jobTitle,
        company: targetApp!.company,
        location: targetApp!.location,
        workMode: targetApp!.workMode,
        salaryMin: targetApp!.salaryMin,
        salaryMax: targetApp!.salaryMax,
        salaryCurrency: targetApp!.salaryCurrency || 'BDT',
        requiredSkills: targetApp!.matchedSkills,
        description: '',
        applyUrl: targetApp!.applyUrl,
        source: (targetApp!.source as JobSource) || 'Imported URL',
        easyApply: false,
        postedAt: targetApp!.appliedAt,
        syncedAt: new Date().toISOString(),
        recruiterName: targetApp!.recruiterName,
        recruiterEmail: targetApp!.recruiterEmail,
        recruiterPhone: targetApp!.recruiterPhone,
        companyLinkedinUrl: targetApp!.companyLinkedinUrl,
        recruiterLinkedinUrl: targetApp!.recruiterLinkedinUrl,
      };

      const enriched = await enrichJobFromUrl(syntheticJob);

      if (targetJob) {
        Object.assign(targetJob, enriched);
      }
      if (targetApp) {
        if (enriched.recruiterName && !targetApp.recruiterName) {
          targetApp.recruiterName = enriched.recruiterName;
        }
        if (enriched.recruiterEmail && !targetApp.recruiterEmail) {
          targetApp.recruiterEmail = enriched.recruiterEmail;
        }
        if (enriched.recruiterPhone && !targetApp.recruiterPhone) {
          targetApp.recruiterPhone = enriched.recruiterPhone;
        }
        if (enriched.companyLinkedinUrl) {
          targetApp.companyLinkedinUrl = enriched.companyLinkedinUrl;
        }
        if (enriched.recruiterLinkedinUrl) {
          targetApp.recruiterLinkedinUrl = enriched.recruiterLinkedinUrl;
        }
        targetApp.updatedAt = new Date().toISOString();
      }

      saveStore(store);
      res.json({
        enriched,
        application: targetApp || null,
        applications: store.applications,
        jobs: buildEvaluatedJobs(store),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'যোগাযোগ তথ্য সংগ্রহ করা যায়নি।' });
    }
  });

  app.post('/api/applications/personalize', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY পাওয়া যায়নি। AI দিয়ে ব্যক্তিগতকৃত CV ও কভার লেটার তৈরি করতে সার্ভার এনভায়রনমেন্টে GEMINI_API_KEY সেট করুন।',
        });
        return;
      }

      const store = loadStore();
      const { applicationId, jobId } = req.body as {
        applicationId?: string;
        jobId?: string;
      };

      const appRecord = applicationId
        ? store.applications.find((a) => a.id === applicationId)
        : store.applications.find((a) => a.jobId === jobId);

      const job = store.jobs.find((j) => j.id === (jobId || appRecord?.jobId));

      if (!appRecord && !job) {
        res.status(404).json({ error: 'পার্সোনালাইজেশনের জন্য চাকরি বা আবেদনটি পাওয়া যায়নি।' });
        return;
      }

      // Enrich job details first if description is short or missing contacts
      let liveDetails: Partial<JobListing> = {};
      if (job && (!job.description || job.description.length < 180)) {
        liveDetails = await enrichJobFromUrl(job);
        Object.assign(job, liveDetails);
      }

      const jobTitle = job?.title || appRecord!.jobTitle;
      const company = job?.company || appRecord!.company;
      const location = job?.location || appRecord!.location;
      const jobDesc = job?.description || `${jobTitle} at ${company} (${location})`;
      const requiredSkills = job?.requiredSkills || appRecord?.matchedSkills || [];
      const recruiterName =
        appRecord?.recruiterName || job?.recruiterName || 'Hiring Manager';

      const cvTemplate =
        store.profile.cvTemplate?.templateText || DEFAULT_CV_TEMPLATE_TEXT;
      const coverTemplate =
        store.profile.cvTemplate?.coverLetterTemplateText ||
        DEFAULT_COVER_LETTER_TEMPLATE_TEXT;
      const resumeTruth =
        store.profile.activeResume?.extractedText || DEFAULT_CV_TEMPLATE_TEXT;

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `You are a precision executive career writer tailoring an authentic CV, Cover Letter, and Outreach Follow-Up Email for candidate ${store.profile.fullName}.

STRICT GROUNDING RULES:
1. NEVER fabricate employers, job titles, degrees, dates, or certifications that do not exist in the Candidate Source Truth or Uploaded CV Template.
2. Follow the exact section headings, structure, and formatting style of the Uploaded CV Template and Cover Letter Template below.
3. Highlight the exact transferable skills and achievements (Prothom Alo, bdnews24.com, Walton Digi-Tech, BUBT CSE) that match this specific job (whether IT Operations, Software Engineering, SOC Analyst, or Technical Sales / Business Development / Marketing Analytics).
4. Write all outputs in crisp, natural, ATS-friendly professional English.
5. Keep candidate contact info accurate:
   - Name: ${store.profile.fullName}
   - Phone: ${store.profile.phone || '+8801748008483'}
   - Email: ${store.profile.notificationEmail}
   - Portfolio: ${store.profile.portfolioUrl || 'https://shahistiakshanto.netlify.app/'}
   - LinkedIn: ${store.profile.linkedinUrl || 'https://www.linkedin.com/in/istiak2426'}
   - GitHub: ${store.profile.githubUrl || 'https://github.com/istiak2426'}

TARGET JOB:
- Role: ${jobTitle}
- Company: ${company}
- Location: ${location}
- Required / Detected Skills: ${requiredSkills.join(', ')}
- Job Description: ${jobDesc.slice(0, 2500)}
- Recruiter / Contact: ${recruiterName}

CANDIDATE SOURCE TRUTH (RESUME):
${resumeTruth.slice(0, 3500)}

UPLOADED CV TEMPLATE (FOLLOW THIS STRUCTURE):
${cvTemplate.slice(0, 3500)}

UPLOADED COVER LETTER TEMPLATE (FOLLOW THIS STYLE):
${coverTemplate.slice(0, 2000)}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              personalizedCvText: {
                type: Type.STRING,
                description:
                  'Complete tailored plain-text CV following the uploaded template structure and grounded only in verified facts.',
              },
              personalizedCoverLetter: {
                type: Type.STRING,
                description:
                  'Complete tailored English cover letter addressed to the company and aligned to this exact job description.',
              },
              personalizedColdEmail: {
                type: Type.STRING,
                description:
                  'Concise 120-word direct recruiter outreach / follow-up email + LinkedIn DM pitch referencing role, matched experience, phone, and portfolio.',
              },
            },
            required: [
              'personalizedCvText',
              'personalizedCoverLetter',
              'personalizedColdEmail',
            ],
          },
        },
      });

      const rawJson = response.text;
      if (!rawJson) {
        throw new Error('Gemini মডেল থেকে খালি উত্তর পাওয়া গেছে।');
      }

      const parsed = JSON.parse(rawJson) as {
        personalizedCvText: string;
        personalizedCoverLetter: string;
        personalizedColdEmail: string;
      };

      const nowIso = new Date().toISOString();

      if (appRecord) {
        appRecord.personalizedCvText = parsed.personalizedCvText;
        appRecord.personalizedCoverLetter = parsed.personalizedCoverLetter;
        appRecord.personalizedColdEmail = parsed.personalizedColdEmail;
        appRecord.tailoredCoverNote = parsed.personalizedCoverLetter;
        appRecord.personalizedAt = nowIso;
        appRecord.updatedAt = nowIso;
        if (liveDetails.recruiterEmail && !appRecord.recruiterEmail) {
          appRecord.recruiterEmail = liveDetails.recruiterEmail;
        }
        if (liveDetails.recruiterPhone && !appRecord.recruiterPhone) {
          appRecord.recruiterPhone = liveDetails.recruiterPhone;
        }
        if (liveDetails.companyLinkedinUrl && !appRecord.companyLinkedinUrl) {
          appRecord.companyLinkedinUrl = liveDetails.companyLinkedinUrl;
        }
        appRecord.timeline.unshift({
          id: `evt_${Date.now()}`,
          timestamp: nowIso,
          type: 'NOTE',
          title: 'AI ব্যক্তিগতকৃত CV ও Cover Letter তৈরি হয়েছে',
          detail: `${store.profile.cvTemplate?.filename || 'Template'} অনুসরণ করে ${jobTitle} পদের জন্য কাস্টমাইজ করা হয়েছে।`,
        });
        saveStore(store);
      }

      res.json({
        ...parsed,
        application: appRecord || null,
        applications: store.applications,
        jobs: buildEvaluatedJobs(store),
      });
    } catch (err: any) {
      console.error('Gemini personalize error:', err);
      res.status(500).json({
        error: err?.message || 'AI দিয়ে CV ও কভার লেটার তৈরি করতে সমস্যা হয়েছে।',
      });
    }
  });

  app.post('/api/applications/apply', async (req, res) => {
    const store = loadStore();
    const { jobId, method } = req.body as {
      jobId: string;
      method?: 'Auto-Applied' | 'Manual';
    };

    if (!store.profile.activeResume) {
      res.status(400).json({ error: 'আবেদন জমা দেওয়ার আগে অনুগ্রহ করে একটি রিজিউমি আপলোড করুন।' });
      return;
    }

    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) {
      res.status(404).json({ error: 'চাকরিটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const existing = store.applications.find((a) => a.jobId === jobId);
    if (existing) {
      res.status(409).json({ error: 'এই চাকরিতে ইতিমধ্যেই আবেদন করা হয়েছে।' });
      return;
    }

    // Attempt lightweight contact/description enrichment if missing
    if (!job.recruiterEmail && !job.recruiterPhone) {
      const extra = await enrichJobFromUrl(job);
      Object.assign(job, extra);
    }

    const evalResult = evaluateJob(job, store.profile);
    const now = new Date();
    const nowIso = now.toISOString();
    const cadenceDays = store.profile.followUpCadenceDays || 2;
    const submissionMethod = method || 'Manual';
    const methodLabel =
      submissionMethod === 'Auto-Applied' ? 'স্বয়ংক্রিয়ভাবে প্রস্তুত' : 'ট্র্যাকারে যোগকৃত';

    const newApp: ApplicationRecord = {
      id: `app_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      jobId: job.id,
      jobTitle: job.title,
      company: job.company,
      location: job.location,
      workMode: job.workMode,
      roleCategory: job.roleCategory,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: job.salaryCurrency,
      applyUrl: job.applyUrl,
      source: job.source,
      status: 'Applied',
      appliedAt: nowIso,
      updatedAt: nowIso,
      submissionMethod,
      resumeFilename: store.profile.activeResume.filename,
      matchedSkills: evalResult.matchedSkills,
      skillMatchPct: evalResult.skillMatchPct,
      tailoredCoverNote: renderCoverNote(
        store.profile.coverNoteTemplate,
        job,
        evalResult.matchedSkills,
        store.profile
      ),
      nextFollowUpAt: addBusinessDaysIso(now, cadenceDays),
      followUpCompleted: false,
      followUpCadenceDays: cadenceDays,
      followUpCount: 0,
      recruiterName: job.recruiterName || '',
      recruiterEmail: job.recruiterEmail || '',
      recruiterPhone: job.recruiterPhone || '',
      companyLinkedinUrl: job.companyLinkedinUrl,
      recruiterLinkedinUrl: job.recruiterLinkedinUrl,
      notes: `${store.profile.activeResume.filename} সংযুক্ত করে ${methodLabel}। ${cadenceDays} কর্মদিবস পর ফলো-আপ নির্ধারিত। পোর্টাল লিংকে চূড়ান্ত সাবমিশন নিশ্চিত করুন।`,
      timeline: [
        {
          id: `evt_${Date.now()}`,
          timestamp: nowIso,
          type: 'APPLIED',
          title: `রিজিউমিসহ ${methodLabel}`,
          detail: `${store.profile.activeResume.filename} (${evalResult.skillMatchPct}% মিল) · ${cadenceDays} দিন পর ফলো-আপ।`,
        },
      ],
    };

    store.applications = [newApp, ...store.applications];
    saveStore(store);

    res.json({
      created: [newApp],
      applications: store.applications,
      jobs: buildEvaluatedJobs(store),
    });
  });

  app.post('/api/applications/auto-apply', (req, res) => {
    const store = loadStore();
    if (!store.profile.activeResume) {
      res
        .status(400)
        .json({ error: 'অটো-আবেদন চালু করতে প্রথমে একটি রিজিউমি আপলোড করুন।' });
      return;
    }

    const requestedIds: string[] | undefined = Array.isArray(req.body?.jobIds)
      ? req.body.jobIds
      : undefined;

    const alreadyAppliedIds = new Set(store.applications.map((a) => a.jobId));
    const candidates = store.jobs.filter((job) => {
      if (alreadyAppliedIds.has(job.id)) return false;
      if (requestedIds && !requestedIds.includes(job.id)) return false;
      const evalRes = evaluateJob(job, store.profile);
      return evalRes.qualifiesForAutoApply;
    });

    const batchLimit = store.profile.maxAutoApplyPerBatch || 5;
    const cadenceDays = store.profile.followUpCadenceDays || 2;
    const toSubmit = candidates.slice(0, batchLimit);
    const now = new Date();
    const created: ApplicationRecord[] = [];

    for (let i = 0; i < toSubmit.length; i++) {
      const job = toSubmit[i];
      const evalRes = evaluateJob(job, store.profile);
      const stamp = new Date(now.getTime() + i).toISOString();

      const appRecord: ApplicationRecord = {
        id: `app_${Date.now()}_${i}`,
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        location: job.location,
        workMode: job.workMode,
        roleCategory: job.roleCategory,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        salaryCurrency: job.salaryCurrency,
        applyUrl: job.applyUrl,
        source: job.source,
        status: 'Applied',
        appliedAt: stamp,
        updatedAt: stamp,
        submissionMethod: 'Auto-Applied',
        resumeFilename: store.profile.activeResume.filename,
        matchedSkills: evalRes.matchedSkills,
        skillMatchPct: evalRes.skillMatchPct,
        tailoredCoverNote: renderCoverNote(
          store.profile.coverNoteTemplate,
          job,
          evalRes.matchedSkills,
          store.profile
        ),
        nextFollowUpAt: addBusinessDaysIso(now, cadenceDays),
        followUpCompleted: false,
        followUpCadenceDays: cadenceDays,
        followUpCount: 0,
        recruiterName: job.recruiterName || '',
        recruiterEmail: job.recruiterEmail || '',
        recruiterPhone: job.recruiterPhone || '',
        companyLinkedinUrl: job.companyLinkedinUrl,
        recruiterLinkedinUrl: job.recruiterLinkedinUrl,
        notes: `${evalRes.skillMatchPct}% দক্ষতা মিল থাকায় ${store.profile.activeResume.filename} সহ আবেদন কিউ হয়েছে। ${cadenceDays} কর্মদিবস পর ফলো-আপ।`,
        timeline: [
          {
            id: `evt_${Date.now()}_${i}`,
            timestamp: stamp,
            type: 'APPLIED',
            title: 'যোগ্য পদ ট্র্যাকারে যুক্ত হয়েছে',
            detail: `দক্ষতা (${evalRes.skillMatchPct}%) ও বেতনের শর্ত উত্তীর্ণ। পোর্টাল লিংকে চূড়ান্ত সাবমিশন ও রিক্রুটার ফলো-আপ করুন।`,
          },
        ],
      };

      created.push(appRecord);
    }

    if (created.length > 0) {
      store.applications = [...created, ...store.applications];
      saveStore(store);
    }

    res.json({
      created,
      remainingQualified: Math.max(0, candidates.length - created.length),
      applications: store.applications,
      jobs: buildEvaluatedJobs(store),
    });
  });

  app.patch('/api/applications/:id', (req, res) => {
    const store = loadStore();
    const { id } = req.params;
    const idx = store.applications.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'আবেদনটি পাওয়া যায়নি।' });
      return;
    }

    const current = store.applications[idx];
    const patch = req.body as Partial<ApplicationRecord>;
    const nowIso = new Date().toISOString();
    const newTimeline = [...current.timeline];
    const previousStatus = current.status;

    if (patch.status && patch.status !== current.status) {
      newTimeline.unshift({
        id: `evt_${Date.now()}`,
        timestamp: nowIso,
        type: 'STATUS_CHANGED',
        title: `অবস্থা পরিবর্তন: ${STATUS_BN[current.status]} → ${STATUS_BN[patch.status]}`,
        detail:
          patch.notes && patch.notes !== current.notes
            ? patch.notes
            : 'কেন্দ্রীয় ট্র্যাকার থেকে হালনাগাদ করা হয়েছে।',
      });
    } else if (patch.followUpCompleted && !current.followUpCompleted) {
      newTimeline.unshift({
        id: `evt_${Date.now()}`,
        timestamp: nowIso,
        type: 'FOLLOW_UP',
        title: 'ফলো-আপ সম্পন্ন হয়েছে',
        detail: patch.notes || 'ফলো-আপ কার্যক্রম নথিভুক্ত হয়েছে।',
      });
    }

    const updated: ApplicationRecord = {
      ...current,
      ...patch,
      updatedAt: nowIso,
      timeline: newTimeline,
    };

    store.applications[idx] = updated;
    saveStore(store);

    res.json({
      application: updated,
      previousStatus,
      applications: store.applications,
      jobs: buildEvaluatedJobs(store),
    });
  });

  app.post('/api/applications/:id/followup', (req, res) => {
    const store = loadStore();
    const { id } = req.params;
    const idx = store.applications.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'আবেদনটি পাওয়া যায়নি।' });
      return;
    }

    const { note, nextFollowUpDays } = req.body as {
      note?: string;
      nextFollowUpDays?: number;
    };
    const current = store.applications[idx];
    const now = new Date();
    const nowIso = now.toISOString();

    const nextDate =
      typeof nextFollowUpDays === 'number' && nextFollowUpDays > 0
        ? addBusinessDaysIso(now, nextFollowUpDays)
        : null;

    const updated: ApplicationRecord = {
      ...current,
      updatedAt: nowIso,
      lastContactedAt: nowIso,
      followUpCount: (current.followUpCount || 0) + 1,
      followUpCadenceDays:
        typeof nextFollowUpDays === 'number' && nextFollowUpDays > 0
          ? nextFollowUpDays
          : current.followUpCadenceDays || 2,
      followUpCompleted: nextDate === null,
      nextFollowUpAt: nextDate,
      notes: note ? note : current.notes,
      timeline: [
        {
          id: `evt_${Date.now()}`,
          timestamp: nowIso,
          type: 'FOLLOW_UP',
          title: `ফলো-আপ #${(current.followUpCount || 0) + 1} সংরক্ষিত`,
          detail: note || 'ফলো-আপ যোগাযোগ সম্পন্ন করে পরবর্তী রিমাইন্ডার নির্ধারণ করা হয়েছে।',
        },
        ...current.timeline,
      ],
    };

    store.applications[idx] = updated;
    saveStore(store);

    res.json({
      application: updated,
      applications: store.applications,
    });
  });

  app.delete('/api/applications/:id', (req, res) => {
    const store = loadStore();
    store.applications = store.applications.filter((a) => a.id !== req.params.id);
    saveStore(store);
    res.json({
      applications: store.applications,
      jobs: buildEvaluatedJobs(store),
    });
  });

  app.post('/api/notifications', (req, res) => {
    const store = loadStore();
    const record = req.body as Omit<NotificationRecord, 'id' | 'createdAt'>;
    const entry: NotificationRecord = {
      id: `notif_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString(),
      ...record,
    };

    store.notifications = [entry, ...store.notifications].slice(0, 100);

    if (entry.applicationId && entry.deliveryStatus === 'Sent via Gmail') {
      const appIdx = store.applications.findIndex((a) => a.id === entry.applicationId);
      if (appIdx !== -1) {
        const current = store.applications[appIdx];
        if (entry.trigger === 'Follow-Up Sent') {
          current.followUpCount = (current.followUpCount || 0) + 1;
          current.lastContactedAt = entry.createdAt;
          const cadence = current.followUpCadenceDays || store.profile.followUpCadenceDays || 2;
          current.nextFollowUpAt = addBusinessDaysIso(new Date(), cadence);
        }
        current.timeline.unshift({
          id: `evt_${Date.now()}`,
          timestamp: entry.createdAt,
          type: 'EMAIL_SENT',
          title:
            entry.trigger === 'Follow-Up Sent'
              ? 'রিক্রুটারকে Gmail ফলো-আপ পাঠানো হয়েছে'
              : 'ইমেইল বিজ্ঞপ্তি পাঠানো হয়েছে',
          detail: `${entry.recipient} ঠিকানায় পাঠানো হয়েছে (${entry.subject})`,
        });
      }
    }

    saveStore(store);
    res.json({
      notifications: store.notifications,
      applications: store.applications,
    });
  });

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API Error:', err);
    res.status(err?.status || 500).json({
      error: err?.message || 'সার্ভারে একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।',
    });
  });

  return app;
}

const app = createApiApp();

export default app;
