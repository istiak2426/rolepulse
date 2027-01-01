import express from 'express';
import { AsyncLocalStorage } from 'async_hooks';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfile,
  CvSource,
  CvTemplateInfo,
  DealPriority,
  EvaluatedJob,
  FollowUpChannel,
  JobEvaluation,
  JobListing,
  JobRegion,
  JobSource,
  NotificationRecord,
  PreparedApplicationKit,
  ResumeInfo,
  RoleCategory,
  SyncMeta,
  WorkMode,
} from '../src/types';

const DEFAULT_ENABLED_SOURCES: JobSource[] = [
  'Bdjobs Live',
  'SkillJobs BD',
  'Nextjobz BD',
  'LinkedIn Feed',
];

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS
  ? path.join('/tmp', 'rolepulse-data')
  : path.join(process.cwd(), 'data');
const RESUMES_DIR = path.join(DATA_DIR, 'resumes');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const USERS_DIR = path.join(DATA_DIR, 'users');
const USERS_UPLOADS_DIR = path.join(DATA_DIR, 'user-uploads');

interface UserContext {
  uid: string;
  email: string;
  name: string;
  isOwner: boolean;
  userKey: string;
  storePath: string;
  uploadsDir: string;
}

const userContextStorage = new AsyncLocalStorage<UserContext>();

try {
  fs.mkdirSync(RESUMES_DIR, { recursive: true });
  fs.mkdirSync(USERS_DIR, { recursive: true });
  fs.mkdirSync(USERS_UPLOADS_DIR, { recursive: true });
} catch {
  // Serverless environments fall back to in-memory storage if directory creation fails
}

let memoryStore: StoreData | null = null;
const memoryResumes = new Map<string, { buffer: Buffer; mimeType: string }>();
const userStores = new Map<string, StoreData>();
const userMemoryResumes = new Map<string, { buffer: Buffer; mimeType: string }>();

function getActiveUserContext(): UserContext | undefined {
  return userContextStorage.getStore();
}

function getSafeUserUploadsDir(ctx?: UserContext): string {
  if (!ctx || ctx.isOwner) return RESUMES_DIR;
  const resolved = path.resolve(ctx.uploadsDir);
  const root = path.resolve(USERS_UPLOADS_DIR);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error('Invalid user upload directory.');
  }
  return resolved;
}

const STATUS_BN: Record<ApplicationStatus, string> = {
  Saved: 'লিড সংরক্ষিত',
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
I FIND WHAT'S SLOWING BUSINESS DOWN, AND FIX IT
+8801748008483 | istiak2426@gmail.com | Dhaka, Bangladesh | shahistiakshanto.netlify.app

HOW I WORK
- I listen for the pain. I sit between editorial, business and infrastructure teams, and learn what is actually broken before I touch any code.
- I translate. I explain technical findings to non-technical stakeholders in plain language, so decisions get made faster.
- I map problems to solutions. Slow reports, repeated manual work, broken data: I turn each one into a clear, working fix.

TOOLKIT
- Data: SQL Server, MariaDB, SQL reporting, query optimization, ETL, data validation
- Automation & software: Python, C#, JavaScript, ASP.NET, Node.js, REST APIs, Git
- Systems: Windows Server, Linux, enterprise application support, user access management
- Learning: Elastic/Wazuh log analysis, OAuth/OIDC, LLM-assisted workflows

PROBLEMS I'VE SOLVED
- Slow, unreliable reports -> rebuilt SQL reports and optimized queries to improve reporting performance.
- Repetitive manual data work -> automated recurring data transformation with Python.
- Production data issues -> validated data and worked with business and infrastructure teams to restore reliable service.
- Editorial teams needing tools that work -> integrated REST APIs and built features for a high-traffic news platform.
- A national project at massive scale -> supported deployment and troubleshooting of software on 400,000+ tablets (Jonoshumari 2022).

EXPERIENCE
ENTERPRISE APPLICATION EXECUTIVE | Prothom Alo | Mar 2024 – Present
SQL reporting, Python automation, application support, access management, and clear documentation for stakeholders.

JUNIOR SOFTWARE ENGINEER | bdnews24.com | Jun 2022 – Feb 2024
Query optimization, production issue investigation, REST API integration for editorial workflows.

IT INTERN | Walton Digi-Tech Industries Ltd. | Jan 2022 – Jun 2022
Enterprise software deployment and troubleshooting across a 400,000+ device fleet.

EDUCATION
B.SC. IN COMPUTER SCIENCE & ENGINEERING | Bangladesh University of Business & Technology (BUBT) | 2015–2019 | CGPA: 2.95/4.00
HIGHER SECONDARY CERTIFICATE | Bangladesh Navy College, Dhaka | 2012–2014 | GPA: 4.80/5.00`;

const DEFAULT_COVER_LETTER_TEMPLATE_TEXT = `SHAH ISTIAK SHANTO
Dhaka, Bangladesh
Phone: +8801748008483
Email: istiak2426@gmail.com
Portfolio: shahistiakshanto.netlify.app

Subject: Application for the {{jobTitle}} Position at {{company}}

Dear {{recruiterNameOrTeam}},

I am writing to express my interest in the {{jobTitle}} position at {{company}}. With professional experience in enterprise application support, software development, SQL reporting, and Python-based automation, I believe I can contribute effectively to your team's technical and operational goals.

Currently, I am working as an Enterprise Application Executive at Prothom Alo, where I focus on SQL reporting, automating recurring business data processes using Python, application support, and stakeholder coordination. Previously, I worked as a Junior Software Engineer at bdnews24.com, gaining hands-on experience in SQL query optimization, production issue investigation, and REST API integration for editorial workflows.

My professional experience has helped me develop a practical approach to solving business and technical challenges. I enjoy identifying inefficient processes, improving data reliability, automating repetitive tasks, and building solutions that make everyday operations more efficient. I also have experience with Python, SQL Server, MariaDB, JavaScript, Node.js, C#, ASP.NET, REST APIs, and enterprise application environments.

I hold a Bachelor of Science in Computer Science and Engineering from Bangladesh University of Business & Technology (BUBT). I am continuously expanding my technical knowledge and exploring new technologies to improve my problem-solving capabilities.

I would welcome the opportunity to bring my technical skills, analytical mindset, and commitment to continuous improvement to {{company}}. Thank you for considering my application. I look forward to the opportunity to discuss how my experience and abilities align with your requirements.

Sincerely,
Shah Istiak Shanto`;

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
    // Strip broken double-decoded UTF-8 emoji sequences (e.g. ðŸ –ï¸ )
    .replace(/ðŸ[^\s]{0,6}/g, '')
    .replace(/ï¸\x8f|ï¸/g, '')
    .replace(/[\u00f0-\u00f4][\u0080-\u00bf]{1,4}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return out;
}

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'refid',
  'trackingid',
  'trk',
  'fbclid',
  'gclid',
  'currentjobid',
  'ebm',
]);

function sanitizeJobUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  const decoded = decodeHtmlEntities(String(rawUrl).trim());
  if (!/^https?:\/\//i.test(decoded)) return '';

  // Fix legacy Bdjobs ASP redirect links -> clean canonical bdjobs.com/h/details/{id}
  const bdLegacyMatch = decoded.match(/jobs\.bdjobs\.com\/(?:jobdetails\.asp\?id=|jobdetails\/)(\d+)/i);
  if (bdLegacyMatch) {
    return `https://bdjobs.com/h/details/${bdLegacyMatch[1]}`;
  }

  try {
    const parsed = new URL(decoded);
    parsed.hostname = parsed.hostname.toLowerCase();
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    const cleanStr = parsed.toString().replace(/\?$/, '');
    // Reject generic directory URLs when a specific posting URL is required
    if (
      /^https?:\/\/(www\.)?nextjobz\.com\.bd\/jobs\/?$/i.test(cleanStr) ||
      /^https?:\/\/(www\.)?skill\.jobs\/jobs\/?$/i.test(cleanStr) ||
      /^https?:\/\/(www\.)?bdjobs\.com\/?$/i.test(cleanStr)
    ) {
      return '';
    }
    return cleanStr;
  } catch {
    return decoded;
  }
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
): {
  min: number | null;
  max: number | null;
  currency?: 'BDT' | 'USD' | 'EUR' | 'JPY' | 'KRW' | 'CNY';
} {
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

  // EUR salary detection (e.g., €65,000 - €90,000 or €80k)
  const eurRange = text.match(
    /(?:€|eur\s*)\s*(\d{2,3}(?:[.,]\d{3})+|\d{2,3}\s*[kK])\s*[-–to]+\s*(?:€|eur\s*)?\s*(\d{2,3}(?:[.,]\d{3})+|\d{2,3}\s*[kK])/i
  );
  if (eurRange) {
    const normEur = (val: string) => {
      const clean = val.replace(/[\s,.]/g, '').toLowerCase();
      if (clean.endsWith('k')) return parseInt(clean.slice(0, -1), 10) * 1000;
      const num = parseInt(clean, 10);
      return num < 1000 ? num * 1000 : num;
    };
    const min = normEur(eurRange[1]);
    const max = normEur(eurRange[2]);
    if (min >= 20000 && max >= min && max <= 300000) {
      return { min, max, currency: 'EUR' };
    }
  }
  const singleEur = text.match(/(?:€|eur\s*)\s*(\d{2,3}(?:[.,]\d{3})+|\d{2,3}\s*[kK])/i);
  if (singleEur) {
    const clean = singleEur[1].replace(/[\s,.]/g, '').toLowerCase();
    const num = clean.endsWith('k')
      ? parseInt(clean.slice(0, -1), 10) * 1000
      : parseInt(clean, 10);
    if (num >= 25000 && num <= 300000) {
      return { min: Math.round(num * 0.85), max: num, currency: 'EUR' };
    }
  }

  // JPY salary detection (e.g., ¥6,000,000 - ¥10,000,000 or 6M - 10M JPY)
  const jpyRange = text.match(
    /(?:¥|jpy\s*)\s*(\d{1,2}(?:\.\d)?[mM]|\d{1,2}(?:,\d{3}){2})\s*[-–to~]+\s*(?:¥|jpy\s*)?\s*(\d{1,2}(?:\.\d)?[mM]|\d{1,2}(?:,\d{3}){2})/i
  );
  if (jpyRange) {
    const normJpy = (val: string) => {
      const clean = val.replace(/[\s,]/g, '').toLowerCase();
      if (clean.endsWith('m')) return Math.round(parseFloat(clean.slice(0, -1)) * 1_000_000);
      return parseInt(clean, 10);
    };
    const min = normJpy(jpyRange[1]);
    const max = normJpy(jpyRange[2]);
    if (min >= 2_500_000 && max >= min && max <= 30_000_000) {
      return { min, max, currency: 'JPY' };
    }
  }

  return { min: null, max: null };
}

function inferJobRegion(location: string, source: string): JobRegion {
  const loc = cleanMojibake(location || '').toLowerCase();
  if (source === 'Bdjobs Live' || source === 'SkillJobs BD' || source === 'Nextjobz BD') {
    return 'Bangladesh';
  }
  if (source === 'JapanDev') return 'Japan';
  if (source === 'DevKorea') return 'South Korea';
  if (source === 'BerlinStartupJobs') return 'Germany';
  if (
    /\b(germany|deutschland|berlin|munich|münchen|hamburg|frankfurt|stuttgart|cologne|köln|düsseldorf|dusseldorf|leipzig|bavaria|nrw|baden-württemberg|karlsruhe|bonn|heidelberg|dresden|hannover|bremen|essen|dortmund)\b/i.test(
      loc
    )
  ) {
    return 'Germany';
  }
  if (
    /\b(japan|tokyo|osaka|kyoto|fukuoka|yokohama|nagoya|sapporo|shibuya|minato|shinjuku|kobe|hiroshima|sendai|kanagawa)\b/i.test(
      loc
    )
  ) {
    return 'Japan';
  }
  if (
    /\b(south korea|korea|seoul|busan|pangyo|incheon|daegu|daejeon|suwon|seongnam|gangnam|gyeonggi)\b/i.test(
      loc
    )
  ) {
    return 'South Korea';
  }
  if (
    /\b(china|beijing|shanghai|shenzhen|hangzhou|guangzhou|chengdu|nanjing|wuhan|xi'an|xian|suzhou|chongqing|tianjin|changsha|xiamen|zhuhai|dongguan|guangdong|zhejiang|jiangsu|shaanxi)\b/i.test(
      loc
    )
  ) {
    return 'China';
  }
  if (
    /\b(dhaka|bangladesh|chittagong|chattogram|sylhet|rajshahi|khulna|gazipur|narayanganj|uttara|banani|gulshan|mohakhali|dhanmondi|mirpur|motijheel|baridhara|karwan|badda)\b/i.test(
      loc
    )
  ) {
    return 'Bangladesh';
  }
  return 'Remote';
}

function classifyRole(
  title: string,
  extraText = '',
  includeSalesMarketing = true,
  allowInternational = false
): RoleCategory | null {
  const cleanTitle = cleanMojibake(title).toLowerCase();
  if (!cleanTitle) return null;

  // Hard exclusions for unrelated industries/trades
  if (
    /\b(nurse|phlebotomist|medical|doctor|physician|pharmacist|endoscopy|laparoscopy|speech.?language|therapist|spoken english|teacher|lecturer|professor|legal advisor|advocate|driver|chef|cook|cleaner|sweeper|peon|security guard|electrician|mechanic|civil engineer|mechanical engineer|architect|structural|power supply|rail|metro|garments|merchandiser|sewing|receptionist|front desk|office assistant|housekeeping|delivery rider|linguist|translator|interpreter|mtpe)\b/i.test(
      cleanTitle
    )
  ) {
    return null;
  }

  // Only exclude German/EU-only phrasing when NOT pulling international feeds
  if (
    !allowInternational &&
    (/\b(deutschland|österreich|schweiz|teilzeit|vollzeit|werkstudent|öffentlicher sektor)\b/i.test(
      cleanTitle
    ) ||
      /\(\s*[mwd]\s*\/\s*[mwd]\s*\/\s*[mwd]\s*\)/i.test(cleanTitle))
  ) {
    return null;
  }

  // Check Sales, Marketing & Business Development FIRST so hybrid roles (e.g. "IT Sales", "Tech BD") rank first
  if (includeSalesMarketing) {
    const salesMktPattern =
      /\b(sales|business development|biz dev|account executive|account manager|key account|corporate sales|enterprise sales|field sales|inside sales|marketing|digital marketing|brand manager|brand executive|growth|seo|sem|performance marketing|social media|content marketing|content strategist|b2b|b2c|it sales|saas sales|lead generation|relationship manager|client success|customer success|crm|territory manager|area sales|regional sales|sales executive|sales officer|sales manager|marketing executive|marketing officer|marketing manager|telesales|telemarketing|client servicing|client service|commercial|merchandising executive)\b/i;
    if (salesMktPattern.test(cleanTitle)) {
      return 'Sales & Marketing';
    }
  }

  // Secondary: IT, Networking & Software Development
  const techTitlePattern =
    /\b(frontend|front-end|backend|back-end|full.?stack|software engineer|software developer|enterprise application|system engineer|systems engineer|system admin|systems admin|platform engineer|devops|site reliability|sre|cloud engineer|network engineer|network admin|networking|ccna|mikrotik|cisco|noc engineer|firewall|hardware|infrastructure|web developer|it operations|it executive|it officer|it manager|it support|application support|technical support|support engineer|helpdesk|soc analyst|security operations|cybersecurity|information security|security analyst|database|dba|etl|erp|react|next\.js|node\.?js|java|spring|\.net|asp\.net|c#|kubernetes|terraform|qa engineer|sdet|data engineer|data analyst|python developer)\b/i;

  if (techTitlePattern.test(cleanTitle)) {
    return 'Tech';
  }

  if (/\b(developer|programmer|software|it specialist|sysadmin|mis officer|mis executive)\b/i.test(cleanTitle)) {
    return 'Tech';
  }
  if (
    /\bengineer\b/i.test(cleanTitle) &&
    /\b(react|node|typescript|javascript|python|\.net|java|sql|linux|aws|docker|kubernetes|cloud|software|backend|frontend|api|network|cisco|mikrotik|router|switch|server)\b/i.test(
      `${cleanTitle} ${extraText}`.toLowerCase()
    )
  ) {
    return 'Tech';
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

  // Reject German / EU-locked markers regardless
  if (
    /\b(deutschland|österreich|schweiz|germany|german|berlin|cologne|munich|hamburg|frankfurt|europe only|eu only|emea only|us only|usa only|u\.s\.|united states|canada only|uk only)\b/i.test(
      loc
    ) ||
    /\(\s*[mwd]\s*\/\s*[mwd]\s*\/\s*[mwd]\s*\)/i.test(loc)
  ) {
    return false;
  }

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

  // Reject country/region-locked remote roles outside Bangladesh
  if (
    /\b(united kingdom|london|france|french|spain|spanish|italy|italian|netherlands|dutch|latam|argentina|mexico|brazil|colombia|australia|sydney|melbourne|india|philippines|pakistan|nigeria|egypt|kenya|poland|polish|portugal|romania|ukraine|georgian|kazakh|russian|texas|california|new york|florida|canada|toronto|ireland|bulgaria|hungary)\b/i.test(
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
    id: 'res_shanto_priority_v4',
    filename: 'Shah_Istiak_Shanto_Resume__2__7ca50946.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 398810,
    uploadedAt: nowIso,
    fileUrl: '/api/assets/Shah_Istiak_Shanto_Resume__2__7ca50946.pdf',
    extractedText:
      "SHAH ISTIAK SHANTO — I find what's slowing business down, and fix it. Dhaka, Bangladesh | Phone: +8801748008483 | Email: istiak2426@gmail.com | Website: shahistiakshanto.netlify.app. HOW I WORK: I listen for the pain (sit between editorial, business and infrastructure teams to learn what is actually broken before touching code). I translate (explain technical findings to non-technical stakeholders in plain language so decisions get made faster). I map problems to solutions (slow reports, repeated manual work, broken data turned into clear, working fixes). TOOLKIT: Data: SQL Server, MariaDB, SQL reporting, query optimization, ETL, data validation. Automation & software: Python, C#, JavaScript, ASP.NET, Node.js, REST APIs, Git. Systems: Windows Server, Linux, enterprise application support, user access management. Learning: Elastic/Wazuh log analysis, OAuth/OIDC, LLM-assisted workflows. PROBLEMS I'VE SOLVED: Rebuilt SQL reports and optimized queries for faster reporting performance; automated recurring data transformation with Python; validated production data and collaborated with business/infrastructure teams to restore reliable service; integrated REST APIs and built features for editorial teams on a high-traffic news platform; supported deployment and troubleshooting of software on 400,000+ tablets (Jonoshumari 2022). EXPERIENCE: Enterprise Application Executive at Prothom Alo (Mar 2024 – Present); Junior Software Engineer at bdnews24.com (Jun 2022 – Feb 2024); IT Intern at Walton Digi-Tech Industries Ltd. (Jan 2022 – Jun 2022). EDUCATION: B.Sc. in Computer Science & Engineering, Bangladesh University of Business & Technology (BUBT), 2015–2019, CGPA: 2.95/4.00; Higher Secondary Certificate, Bangladesh Navy College, Dhaka, 2012–2014, GPA: 4.80/5.00.",
    extractedSkills: shantoSkills,
  };

  const defaultCvTemplate: CvTemplateInfo = {
    id: 'tpl_shanto_master_v4',
    filename: 'Shah_Istiak_Shanto_Resume_and_Cover_Letter_Master.txt',
    mimeType: 'text/plain',
    uploadedAt: nowIso,
    updatedAt: nowIso,
    templateText: DEFAULT_CV_TEMPLATE_TEXT,
    coverLetterTemplateText: DEFAULT_COVER_LETTER_TEMPLATE_TEXT,
  };

  const profile: CandidateProfile = {
    fullName: 'Shah Istiak Shanto',
    headline:
      'Software Engineer (Node.js, SQL, Python automation) · Visa Sponsorship (DE, JP, KR, CN)',
    phone: '+880 1748 008483',
    portfolioUrl: 'https://shahistiakshanto.netlify.app/',
    linkedinUrl: 'https://www.linkedin.com/in/istiak2426',
    githubUrl: 'https://github.com/istiak2426',
    targetQuery:
      'Software Engineer, Node.js, Python, SQL, Backend, Application Support, IT Operations, Sales, Marketing',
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
    maxAutoApplyPerBatch: 25,
    followUpCadenceDays: 2,
    coverNoteTemplate:
      'Dear Hiring Team, I am applying for the "{{jobTitle}}" position at {{company}}. With 5 years of experience at Prothom Alo and bdnews24.com in {{matchedSkills}}, Node.js/Python automation, SQL optimization, and REST APIs, I am eager to contribute (seeking international visa sponsorship where applicable; English B2, German A1). Portfolio: {{portfolioUrl}} | Phone: {{phone}}. Best regards, {{fullName}}.',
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

function derivePriority(skillMatchPct: number): DealPriority {
  if (skillMatchPct >= 75) return 'High';
  if (skillMatchPct >= 50) return 'Medium';
  return 'Low';
}

function suggestNextAction(
  status: ApplicationStatus,
  followUpCount: number,
  hasEmail: boolean,
  hasPhone: boolean
): string {
  if (status === 'Saved') return 'AI CV তৈরি করে পোর্টালে আবেদন করুন';
  if (status === 'Offer') return 'অফার ও বেতন আলোচনা চূড়ান্ত করুন';
  if (status === 'Rejected' || status === 'Withdrawn') return 'বন্ধ / পরবর্তী সুযোগ দেখুন';
  if (status === 'Interview') return 'ইন্টারভিউ প্রস্তুতি ও Thank-You Email';
  if (status === 'Screening') return 'স্ক্রিনিং ফলো-আপ ও রেফারেন্স শেয়ার';
  if (followUpCount === 0) {
    if (hasEmail) return 'Follow-Up #1: রিক্রুটারকে Email + LinkedIn';
    if (hasPhone) return 'Follow-Up #1: সরাসরি কল/WhatsApp + LinkedIn';
    return 'Follow-Up #1: LinkedIn-এ HR ফলো ও মেসেজ';
  }
  if (followUpCount === 1) return 'Follow-Up #2: কল / WhatsApp / Email বাম্প';
  return `Follow-Up #${followUpCount + 1}: চূড়ান্ত স্ট্যাটাস চেক`;
}

function stripJobForPublicCatalog(j: JobListing): JobListing | null {
  if (j.source === 'Imported URL' || !DEFAULT_ENABLED_SOURCES.includes(j.source)) {
    return null;
  }
  const cleanUrl = sanitizeJobUrl(j.applyUrl);
  if (!cleanUrl) return null;
  const { preparedKit: _omitKit, ...rest } = j;
  return {
    ...rest,
    title: cleanMojibake(j.title),
    company: cleanMojibake(j.company),
    applyUrl: cleanUrl,
    region: j.region || inferJobRegion(j.location, j.source),
  };
}

function loadOwnerStoreInternal(): StoreData {
  if (memoryStore) {
    return memoryStore;
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as StoreData;
      if (parsed && parsed.profile && Array.isArray(parsed.jobs)) {
        const fresh = createInitialStore();
        // Migrate previous default CVs seamlessly to owner's priority CV
        if (
          !parsed.profile.activeResume ||
          parsed.profile.activeResume.id === 'res_shanto_pdf_1' ||
          parsed.profile.activeResume.id === 'res_shanto_pdf_2' ||
          parsed.profile.activeResume.id === 'res_shanto_europass_v3' ||
          parsed.profile.activeResume.filename === 'Shah_Istiak_Shanto__4__07c3bc37.pdf' ||
          parsed.profile.activeResume.filename === 'Shah_Istiak_Shanto_Resume_7ca50946.pdf' ||
          parsed.profile.activeResume.filename === 'Shah_Istiak_Shanto_CV__1__fb2de94c.pdf'
        ) {
          parsed.profile.activeResume = fresh.profile.activeResume;
          parsed.profile.skills = Array.from(
            new Set([...(parsed.profile.skills || []), ...fresh.profile.skills])
          );
        }
        if (
          parsed.profile.activeResume?.fileUrl &&
          parsed.profile.activeResume.fileUrl.startsWith('/assets/aistudio/')
        ) {
          const fname = path.basename(parsed.profile.activeResume.fileUrl);
          parsed.profile.activeResume.fileUrl = `/api/assets/${encodeURIComponent(fname)}`;
        }
        if (
          !parsed.profile.cvTemplate ||
          parsed.profile.cvTemplate.id === 'tpl_shanto_default' ||
          parsed.profile.cvTemplate.id === 'tpl_shanto_v2' ||
          parsed.profile.cvTemplate.id === 'tpl_shanto_europass_v3'
        ) {
          parsed.profile.cvTemplate = fresh.profile.cvTemplate;
        }
        if (parsed.profile.cvTemplate && !parsed.profile.cvTemplate.coverLetterFilename) {
          parsed.profile.cvTemplate.coverLetterFilename =
            'SHAH_ISTIAK_SHANTO_cover_letter_e220c36b.pdf';
        }
        if (parsed.profile.includeSalesMarketing === undefined) {
          parsed.profile.includeSalesMarketing = true;
        }
        if (!parsed.profile.followUpCadenceDays) {
          parsed.profile.followUpCadenceDays = 2;
        }
        if (!parsed.profile.maxAutoApplyPerBatch || parsed.profile.maxAutoApplyPerBatch <= 5) {
          parsed.profile.maxAutoApplyPerBatch = 25;
        }

        // Migrate enabledSources to clean Bangladesh-first boards
        parsed.profile.enabledSources = DEFAULT_ENABLED_SOURCES;
        parsed.profile.includeSalesMarketing = true;
        if (!parsed.profile.targetLocation || !/bangladesh|dhaka/i.test(parsed.profile.targetLocation)) {
          parsed.profile.targetLocation = 'Dhaka, Bangladesh';
        }
        parsed.profile.targetQuery =
          'Sales, Marketing, Business Development, Corporate Sales, IT Support, Networking, Software Engineer';
        parsed.profile.isOwner = true;
        parsed.profile.onboardingCompleted = true;

        // Keep Bangladesh jobs and manually imported URLs only
        parsed.jobs = parsed.jobs
          .filter((j) => {
            if (j.source === 'Imported URL') return true;
            return DEFAULT_ENABLED_SOURCES.includes(j.source);
          })
          .map((j): JobListing | null => {
            const cleanUrl = sanitizeJobUrl(j.applyUrl);
            if (!cleanUrl) return null;
            return {
              ...j,
              title: cleanMojibake(j.title),
              company: cleanMojibake(j.company),
              applyUrl: cleanUrl,
              region: j.region || inferJobRegion(j.location, j.source),
            };
          })
          .filter((j): j is JobListing => j !== null);

        // Migrate stored applications: clean URLs and backfill CRM fields
        parsed.applications = (parsed.applications || []).map((a) => ({
          ...a,
          applyUrl: sanitizeJobUrl(a.applyUrl) || a.applyUrl,
          priority: a.priority || derivePriority(a.skillMatchPct),
          nextAction:
            a.nextAction ||
            suggestNextAction(
              a.status,
              a.followUpCount || 0,
              Boolean(a.recruiterEmail),
              Boolean(a.recruiterPhone)
            ),
          followUpLogs: a.followUpLogs || [],
        }));

        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch (err) {
    console.error('store.json read error, initializing clean store:', err);
  }
  const initial = createInitialStore();
  initial.profile.isOwner = true;
  initial.profile.onboardingCompleted = true;
  if (initial.profile.cvTemplate) {
    initial.profile.cvTemplate.coverLetterFilename =
      'SHAH_ISTIAK_SHANTO_cover_letter_e220c36b.pdf';
  }
  memoryStore = initial;
  try {
    fs.mkdirSync(RESUMES_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
  } catch (err) {
    console.error('store.json write failed, keeping in memory:', err);
  }
  return initial;
}

function getPublicJobCatalog(): { jobs: JobListing[]; syncMeta: SyncMeta } {
  const ownerStore = loadOwnerStoreInternal();
  const publicJobs = (ownerStore.jobs || [])
    .map(stripJobForPublicCatalog)
    .filter((j): j is JobListing => j !== null);
  const liveCounts: Record<string, number> = {};
  for (const j of publicJobs) {
    liveCounts[j.source] = (liveCounts[j.source] || 0) + 1;
  }
  return {
    jobs: publicJobs,
    syncMeta: {
      lastSyncedAt: ownerStore.syncMeta?.lastSyncedAt || null,
      liveSourcesQueried: ownerStore.syncMeta?.liveSourcesQueried || DEFAULT_ENABLED_SOURCES,
      liveCounts,
      totalJobs: publicJobs.length,
    },
  };
}

function createNewUserStore(ctx: UserContext): StoreData {
  const catalog = getPublicJobCatalog();
  const fallbackName = ctx.name || ctx.email.split('@')[0] || 'Candidate';
  const genericCoverNote = [
    'Dear {{recruiterNameOrTeam}},',
    '',
    'I am writing to apply for the {{jobTitle}} position at {{company}}. My background includes {{matchedSkills}}, and I am excited to contribute to your team.',
    '',
    'Please find my CV attached. Feel free to reach me at {{phone}} or review my profile at {{portfolioUrl}}.',
    '',
    'Best regards,',
    '{{fullName}}',
  ].join('\n');

  return {
    profile: {
      fullName: fallbackName,
      headline: '',
      targetQuery: '',
      targetLocation: 'Dhaka, Bangladesh',
      minSalary: 0,
      maxSalary: null,
      salaryCurrency: 'BDT',
      includeUndisclosedSalary: true,
      includeSalesMarketing: true,
      enabledSources: DEFAULT_ENABLED_SOURCES,
      preferredWorkMode: 'Any',
      preferredRoleCategories: [],
      minSkillMatchPct: 15,
      mustHaveSkills: [],
      skills: [],
      activeResume: null,
      cvTemplate: null,
      phone: '',
      portfolioUrl: '',
      linkedinUrl: '',
      githubUrl: '',
      notificationEmail: ctx.email,
      coverNoteTemplate: genericCoverNote,
      autoApplyAfterSync: false,
      notifyOnSubmit: false,
      notifyOnStatusUpdate: false,
      maxAutoApplyPerBatch: 15,
      followUpCadenceDays: 2,
      onboardingCompleted: false,
      isOwner: false,
    },
    jobs: catalog.jobs,
    applications: [],
    notifications: [],
    syncMeta: catalog.syncMeta,
  };
}

function loadStore(): StoreData {
  const ctx = getActiveUserContext();
  if (!ctx || ctx.isOwner) {
    return loadOwnerStoreInternal();
  }

  const cached = userStores.get(ctx.userKey);
  if (cached) {
    return cached;
  }

  const resolvedPath = path.resolve(ctx.storePath);
  const usersRoot = path.resolve(USERS_DIR);
  if (!resolvedPath.startsWith(usersRoot + path.sep)) {
    throw new Error('Invalid user store path.');
  }

  try {
    if (fs.existsSync(resolvedPath)) {
      const parsed = JSON.parse(fs.readFileSync(resolvedPath, 'utf8')) as StoreData;
      if (parsed && parsed.profile && Array.isArray(parsed.jobs)) {
        parsed.profile.isOwner = false;
        if (parsed.profile.onboardingCompleted === undefined) {
          parsed.profile.onboardingCompleted = false;
        }
        if (!Array.isArray(parsed.profile.preferredRoleCategories)) {
          parsed.profile.preferredRoleCategories = [];
        }
        if (!Array.isArray(parsed.profile.enabledSources) || parsed.profile.enabledSources.length === 0) {
          parsed.profile.enabledSources = DEFAULT_ENABLED_SOURCES;
        }
        if (!parsed.profile.notificationEmail) {
          parsed.profile.notificationEmail = ctx.email;
        }
        if (!Array.isArray(parsed.applications)) parsed.applications = [];
        if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
        if (parsed.jobs.length === 0) {
          const catalog = getPublicJobCatalog();
          parsed.jobs = catalog.jobs;
          parsed.syncMeta = catalog.syncMeta;
        }
        userStores.set(ctx.userKey, parsed);
        return parsed;
      }
    }
  } catch (err) {
    console.error('User store read error, initializing clean user store:', err);
  }

  const initial = createNewUserStore(ctx);
  userStores.set(ctx.userKey, initial);
  try {
    fs.mkdirSync(USERS_DIR, { recursive: true });
    fs.mkdirSync(getSafeUserUploadsDir(ctx), { recursive: true });
    fs.writeFileSync(resolvedPath, JSON.stringify(initial, null, 2));
  } catch (err) {
    console.error('User store write failed, keeping in memory:', err);
  }
  return initial;
}

function saveStore(store: StoreData): void {
  const ctx = getActiveUserContext();
  if (!ctx || ctx.isOwner) {
    store.profile.isOwner = true;
    memoryStore = store;
    try {
      fs.mkdirSync(RESUMES_DIR, { recursive: true });
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
    } catch (err) {
      console.error('store.json write failed, kept in memory:', err);
    }
    return;
  }

  store.profile.isOwner = false;
  userStores.set(ctx.userKey, store);
  const resolvedPath = path.resolve(ctx.storePath);
  const usersRoot = path.resolve(USERS_DIR);
  if (!resolvedPath.startsWith(usersRoot + path.sep)) {
    throw new Error('Invalid user store path.');
  }
  try {
    fs.mkdirSync(USERS_DIR, { recursive: true });
    fs.writeFileSync(resolvedPath, JSON.stringify(store, null, 2));
  } catch (err) {
    console.error('User store write failed, kept in memory:', err);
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

    // Approximate monthly BDT conversion for international salaries so global roles evaluate accurately
    const toMonthlyBdt = (amount: number, cur: string): number => {
      if (cur === 'BDT') return amount;
      if (cur === 'USD') return Math.round((amount * 120) / 12);
      if (cur === 'EUR') return Math.round((amount * 130) / 12);
      if (cur === 'JPY') return Math.round((amount * 0.8) / 12);
      if (cur === 'KRW') return Math.round((amount * 0.088) / 12);
      if (cur === 'CNY') return Math.round(amount * 17);
      return amount;
    };

    const convertToProfile = (amount: number) => {
      if (jobCur === profileCur) return amount;
      const monthlyBdt = toMonthlyBdt(amount, jobCur);
      if (profileCur === 'BDT') return monthlyBdt;
      return Math.round((monthlyBdt * 12) / 120);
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

  const preferredCategories = profile.preferredRoleCategories || [];
  if (preferredCategories.length > 0 && job.roleCategory) {
    if (preferredCategories.includes(job.roleCategory)) {
      reasons.unshift(`আপনার পছন্দের ক্যাটাগরি: ${job.roleCategory}`);
    }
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
    const normalizedJob: JobListing = job.region
      ? job
      : { ...job, region: inferJobRegion(job.location, job.source) };
    const evaluation = evaluateJob(normalizedJob, store.profile);
    const existingApp = appByJobId.get(normalizedJob.id);
    return {
      ...normalizedJob,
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
      matchedSkills.length > 0
        ? matchedSkills.join(', ')
        : profile.skills.slice(0, 4).join(', ') || job.requiredSkills.slice(0, 4).join(', ')
    )
    .replace(/\{\{fullName\}\}/g, profile.fullName || 'Candidate')
    .replace(/\{\{portfolioUrl\}\}/g, profile.portfolioUrl || '')
    .replace(/\{\{linkedinUrl\}\}/g, profile.linkedinUrl || '')
    .replace(/\{\{phone\}\}/g, profile.phone || '')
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

function safeIsoDate(raw: unknown, fallback: string): string {
  if (!raw) return fallback;
  const parsed = new Date(String(raw));
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toISOString();
}

async function verifyUrlOk(url: string): Promise<boolean> {
  if (!url) return false;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'HEAD',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
    },
    3200
  );
  if (res && res.status >= 200 && res.status < 400) return true;
  if (res && res.status === 405) {
    const getRes = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      },
      3200
    );
    return Boolean(getRes && getRes.status >= 200 && getRes.status < 400);
  }
  return false;
}

function extractCompanyWebsiteFromHtml(html: string, jobUrl: string): string | undefined {
  let jobHost = '';
  try {
    jobHost = new URL(jobUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    jobHost = '';
  }

  // Prefer JSON-LD hiringOrganization.sameAs
  const ldBlocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const blk of ldBlocks) {
    try {
      const parsed = JSON.parse(blk[1].trim());
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        const sameAs = item?.hiringOrganization?.sameAs;
        if (typeof sameAs === 'string' && /^https?:\/\//i.test(sameAs) && !/linkedin|facebook|twitter|instagram|bdjobs|nextjobz|skill\.jobs/i.test(sameAs)) {
          return sameAs.trim();
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  // Fallback: explicit Website: label link
  const labeled = html.match(/(?:website|web|company site|visit us)[:\s]*<a[^>]*href=["'](https?:\/\/[^"']+)["']/i);
  if (labeled?.[1]) {
    const candidate = labeled[1].trim();
    if (!/linkedin|facebook|twitter|instagram|bdjobs|nextjobz|skill\.jobs|google|youtube|apple\.com|play\.google/i.test(candidate)) {
      return candidate;
    }
  }

  // Fallback: first non-portal domain link in plain text if different from job portal
  const rawMatches = html.match(/https?:\/\/(?:www\.)?[a-z0-9-]+\.(?:com\.bd|com|net|org|io|co)(?:\/[^\s"'<>)]*)?/gi) || [];
  for (const url of rawMatches) {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();
      if (
        host === jobHost ||
        /(bdjobs|nextjobz|skill\.jobs|linkedin|facebook|fb\.|twitter|x\.com|instagram|youtube|google|gstatic|googleapis|cloudflare|jsdelivr|bootstrapcdn|fontawesome|w3\.org|schema\.org|sentry|doubleclick|googletagmanager|citybankplc\.com\/life-at-city|apple\.com|microsoft\.com|mozilla|adobe)/i.test(
          url
        )
      ) {
        continue;
      }
      return `${u.protocol}//${u.hostname}`;
    } catch {
      continue;
    }
  }
  return undefined;
}

function stripHtmlClean(input: string): string {
  return cleanMojibake(
    input
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|div|h\d)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .trim()
  );
}

function buildFilenamePart(raw: string, fallback: string, maxLen = 24): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen)
    .replace(/_+$/g, '');
  return cleaned || fallback;
}

function buildTemplateApplicationKit(
  job: JobListing,
  profile: CandidateProfile,
  matchedSkills: string[],
  isOwner = false
): PreparedApplicationKit {
  const companyPart = buildFilenamePart(job.company, 'Company', 22);
  const rolePart = buildFilenamePart(job.title, 'Role', 26);
  const greeting = job.recruiterName
    ? `Dear ${job.recruiterName},`
    : `Dear Hiring Manager,`;

  if (!isOwner) {
    const name = (profile.fullName || 'Candidate').trim();
    const phone = (profile.phone || '').trim();
    const email = (profile.notificationEmail || '').trim();
    const portfolio = (profile.portfolioUrl || '').trim();
    const linkedin = (profile.linkedinUrl || '').trim();
    const location = (profile.targetLocation || 'Bangladesh').trim();
    const namePart = buildFilenamePart(name, 'Candidate', 24);
    const skillHighlight =
      matchedSkills.length > 0
        ? matchedSkills.slice(0, 8).join(', ')
        : profile.skills.slice(0, 8).join(', ') ||
          job.requiredSkills.slice(0, 8).join(', ') ||
          'problem solving, communication, and execution';

    const contactLineParts = [phone, email, location, portfolio.replace(/^https?:\/\//i, '').replace(/\/$/, '')].filter(Boolean);
    const uploadedCvSource = (
      profile.cvTemplate?.templateText ||
      profile.activeResume?.extractedText ||
      ''
    ).trim();
    const uploadedCoverSource = (profile.cvTemplate?.coverLetterTemplateText || '').trim();

    const personalizedCvText = uploadedCvSource
      ? [
          name.toUpperCase(),
          profile.headline?.trim() || `Tailored CV for ${job.title} at ${job.company}`,
          contactLineParts.join(' | '),
          '',
          'TARGET ROLE ALIGNMENT',
          `Position: ${job.title} — ${job.company}`,
          `Matched Skills: ${skillHighlight}`,
          '',
          'EXPERIENCE & BACKGROUND (FROM YOUR UPLOADED CV)',
          uploadedCvSource.slice(0, 6500),
        ].join('\n')
      : [
          name.toUpperCase(),
          profile.headline?.trim() || `Applicant for ${job.title}`,
          contactLineParts.join(' | '),
          '',
          'TARGET ROLE',
          `${job.title} at ${job.company}`,
          '',
          'KEY SKILLS',
          skillHighlight,
          '',
          'NOTE',
          'Upload your CV in Profile or Onboarding to tailor this automatically from your real experience.',
        ].join('\n');

    const signatureLines = [
      name,
      ...(profile.headline?.trim() ? [profile.headline.trim()] : []),
      ...(phone ? [`Phone: ${phone}`] : []),
      ...(email ? [`Email: ${email}`] : []),
      ...(portfolio ? [`Portfolio: ${portfolio}`] : []),
      ...(linkedin ? [`LinkedIn: ${linkedin}`] : []),
    ];

    const personalizedCoverLetter = uploadedCoverSource
      ? [
          name.toUpperCase(),
          location,
          ...(phone ? [`Phone: ${phone}`] : []),
          ...(email ? [`Email: ${email}`] : []),
          ...(portfolio ? [`Portfolio: ${portfolio}`] : []),
          '',
          `Subject: Application for the ${job.title} Position at ${job.company}`,
          '',
          greeting,
          '',
          uploadedCoverSource.slice(0, 5000),
          '',
          `Specifically for the ${job.title} role at ${job.company}, I am ready to apply my strengths in ${skillHighlight}.`,
          '',
          'Sincerely,',
          name,
        ].join('\n')
      : [
          name.toUpperCase(),
          location,
          ...(phone ? [`Phone: ${phone}`] : []),
          ...(email ? [`Email: ${email}`] : []),
          ...(portfolio ? [`Portfolio: ${portfolio}`] : []),
          '',
          `Subject: Application for the ${job.title} Position at ${job.company}`,
          '',
          greeting,
          '',
          `I am writing to express my interest in the ${job.title} position at ${job.company}. My background and strengths align well with ${skillHighlight}.`,
          '',
          `I am confident I can contribute effectively to ${job.company}'s goals through structured execution, clear communication, and continuous improvement. Please find my CV attached for your review.`,
          '',
          `Thank you for considering my application. I look forward to hearing from you and discussing how I can add value to your team.`,
          '',
          'Sincerely,',
          name,
        ].join('\n');

    const coldEmailSubject = `Application: ${job.title} at ${job.company} — ${name}`;
    const personalizedColdEmail = [
      greeting,
      '',
      `I hope you are doing well. I am applying for the ${job.title} position at ${job.company} and have attached my CV for your consideration.`,
      '',
      `Relevant strengths: ${skillHighlight}.`,
      ...(portfolio || linkedin
        ? [[portfolio ? `Portfolio: ${portfolio}` : '', linkedin ? `LinkedIn: ${linkedin}` : ''].filter(Boolean).join(' | ')]
        : []),
      '',
      `I would welcome the chance to discuss how I can contribute to your team.`,
      '',
      name,
      ...(phone || linkedin || portfolio
        ? [
            [
              phone ? 'Chat on WhatsApp' : '',
              linkedin ? 'LinkedIn' : '',
              portfolio ? 'Portfolio' : '',
            ]
              .filter(Boolean)
              .join(' | '),
          ]
        : []),
    ].join('\n');

    const portalPitch = `I am excited to apply for the ${job.title} role at ${job.company}. My key strengths include ${skillHighlight}, and I am eager to contribute value to your team right away.`;
    const chatOrCallScript = `Hi ${job.recruiterName || `${job.company} HR team`}, this is ${name}. I just applied for the ${job.title} role at ${job.company} (${skillHighlight}). Could we connect briefly about the role?${phone ? ` Phone: ${phone}` : ''}`;
    const followUpScript = `${greeting}\n\nI wanted to kindly follow up on my application for the ${job.title} role at ${job.company}. I remain very interested and would appreciate any update on the next steps.${phone ? `\n\nYou can reach me anytime at ${phone}.` : ''}\n\nBest regards,\n${name}`;

    const actionTip = job.recruiterEmail
      ? `প্রথমে আপনার আপলোড করা মূল সিভি অথবা এডিট করা তৈরিকৃত সিভি বেছে নিন, তারপর পোর্টালে আবেদন করেই ${job.recruiterEmail} ঠিকানায় সরাসরি ইমেইল পাঠান।`
      : `আগে ঠিক করুন কোন সিভি পাঠাবেন (আপলোড করা সিভি বা তৈরিকৃত সিভি), প্রয়োজনে কভার লেটার এডিট করে সেভ করুন এবং এরপর আবেদন লিংক ওপেন করুন।`;

    return {
      recommendedCvFilename: `${namePart}_CV_${companyPart}_${rolePart}.pdf`,
      recommendedCoverLetterFilename: `${namePart}_CoverLetter_${companyPart}_${rolePart}.pdf`,
      personalizedCvText,
      personalizedCoverLetter,
      personalizedColdEmail,
      coldEmailSubject,
      portalPitch,
      chatOrCallScript,
      followUpScript,
      actionTip,
      generatedAt: new Date().toISOString(),
      generatedBy: 'template',
      selectedCvSource: 'portfolio',
    };
  }

  const name = profile.fullName || 'Shah Istiak Shanto';
  const phone = profile.phone || '+880 1748 008483';
  const email = profile.notificationEmail || 'istiak2426@gmail.com';
  const portfolio = profile.portfolioUrl || 'https://shahistiakshanto.netlify.app/';
  const linkedin = profile.linkedinUrl || 'https://www.linkedin.com/in/istiak2426';
  const namePart = buildFilenamePart(name, 'Shah_Istiak_Shanto', 24);
  const isSales = job.roleCategory === 'Sales & Marketing';
  const skillHighlight =
    matchedSkills.length > 0
      ? matchedSkills.slice(0, 6).join(', ')
      : job.requiredSkills.slice(0, 6).join(', ') ||
        (isSales
          ? 'Client Relationship Management, Data-Driven Sales Reporting, Stakeholder Communication, Business Process Analysis'
          : 'SQL Server, Python Automation, Node.js, REST APIs, Enterprise Application Support');

  const headline = isSales
    ? `I TURN BUSINESS BOTTLENECKS INTO CLEAR REPORTING, FASTER DECISIONS & GROWTH`
    : `I FIND WHAT'S SLOWING BUSINESS DOWN, AND FIX IT`;

  const taskSnippetRaw = (job.requirements || job.description || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);

  const personalizedCvText = [
    name.toUpperCase(),
    headline,
    `${phone} | ${email} | Dhaka, Bangladesh | ${portfolio.replace(/^https?:\/\//i, '').replace(/\/$/, '')}`,
    '',
    'HOW I WORK',
    isSales
      ? `- I listen for the pain. I sit between business, client, and operations teams to understand what actually blocks ${job.title} outcomes before recommending a solution.`
      : `- I listen for the pain. I sit between editorial, business and infrastructure teams, and learn what is actually broken before I touch any code.`,
    isSales
      ? `- I translate. I explain numbers, data, and operational findings to non-technical stakeholders and clients in plain language, so decisions get made faster.`
      : `- I translate. I explain technical findings to non-technical stakeholders in plain language, so decisions get made faster.`,
    `- I map problems to solutions. For ${job.company}, I bring a structured approach to ${skillHighlight} — turning bottlenecks into clear, measurable results.`,
    '',
    'TOOLKIT',
    isSales
      ? `- Role Alignment (${job.company}): ${skillHighlight}
- Data & Reporting: SQL Server, MariaDB, SQL reporting, KPI dashboards, query optimization, ETL, data validation
- Automation & Software: Python, JavaScript, Node.js, C#, ASP.NET, REST APIs, Git
- Systems & Coordination: Enterprise application support, stakeholder communication, user access management, Windows Server, Linux`
      : `- Role Alignment (${job.company}): ${skillHighlight}
- Data: SQL Server, MariaDB, SQL reporting, query optimization, ETL, data validation
- Automation & software: Python, C#, JavaScript, ASP.NET, Node.js, REST APIs, Git
- Systems: Windows Server, Linux, enterprise application support, user access management
- Learning: Elastic/Wazuh log analysis, OAuth/OIDC, LLM-assisted workflows`,
    '',
    "PROBLEMS I'VE SOLVED",
    `- Slow, unreliable reports -> rebuilt SQL reports and optimized queries to improve reporting performance.`,
    `- Repetitive manual data work -> automated recurring data transformation with Python.`,
    `- Production data issues -> validated data and worked with business and infrastructure teams to restore reliable service.`,
    `- Editorial teams needing tools that work -> integrated REST APIs and built features for a high-traffic news platform (plus Doinik Obhimot at https://doinikobhimot.vercel.app/).`,
    `- A national project at massive scale -> supported deployment and troubleshooting of software on 400,000+ tablets (Jonoshumari 2022).`,
    '',
    'EXPERIENCE',
    'ENTERPRISE APPLICATION EXECUTIVE | Prothom Alo | Mar 2024 – Present',
    isSales
      ? 'Stakeholder coordination, SQL/KPI reporting, Python workflow automation, application support, and clear documentation for business teams.'
      : 'SQL reporting, Python automation, application support, access management, and clear documentation for stakeholders.',
    '',
    'JUNIOR SOFTWARE ENGINEER | bdnews24.com | Jun 2022 – Feb 2024',
    isSales
      ? 'Cross-team workflow support, REST API integration, production issue investigation, and query optimization for editorial operations.'
      : 'Query optimization, production issue investigation, REST API integration for editorial workflows.',
    '',
    'IT INTERN | Walton Digi-Tech Industries Ltd. | Jan 2022 – Jun 2022',
    'Enterprise software deployment and troubleshooting across a 400,000+ device fleet.',
    '',
    'EDUCATION',
    'B.SC. IN COMPUTER SCIENCE & ENGINEERING | Bangladesh University of Business & Technology (BUBT) | 2015–2019 | CGPA: 2.95/4.00',
    'HIGHER SECONDARY CERTIFICATE | Bangladesh Navy College, Dhaka | 2012–2014 | GPA: 4.80/5.00',
  ].join('\n');

  const personalizedCoverLetter = [
    name.toUpperCase(),
    'Dhaka, Bangladesh',
    `Phone: ${phone}`,
    `Email: ${email}`,
    `Portfolio: ${portfolio.replace(/^https?:\/\//i, '').replace(/\/$/, '')}`,
    '',
    `Subject: Application for the ${job.title} Position at ${job.company}`,
    '',
    greeting,
    '',
    isSales
      ? `I am writing to express my interest in the ${job.title} position at ${job.company}. With professional experience spanning stakeholder coordination, enterprise application support, SQL/KPI reporting, and Python-based automation, I believe I can contribute effectively to your team's business and operational goals.`
      : `I am writing to express my interest in the ${job.title} position at ${job.company}. With professional experience in enterprise application support, software development, SQL reporting, and Python-based automation, I believe I can contribute effectively to your team's technical and operational goals.`,
    '',
    `Currently, I am working as an Enterprise Application Executive at Prothom Alo, where I focus on SQL reporting, automating recurring business data processes using Python, application support, and stakeholder coordination. Previously, I worked as a Junior Software Engineer at bdnews24.com, gaining hands-on experience in SQL query optimization, production issue investigation, and REST API integration for editorial workflows.`,
    '',
    `My professional experience has helped me develop a practical approach to solving business and technical challenges${
      taskSnippetRaw ? ` directly relevant to ${job.company}'s focus on ${skillHighlight}` : ''
    }. I enjoy identifying inefficient processes, improving data reliability, automating repetitive tasks, and building solutions that make everyday operations more efficient. I also have experience with Python, SQL Server, MariaDB, JavaScript, Node.js, C#, ASP.NET, REST APIs, and enterprise application environments.`,
    '',
    `I hold a Bachelor of Science in Computer Science and Engineering from Bangladesh University of Business & Technology (BUBT). I am continuously expanding my technical knowledge and exploring new technologies to improve my problem-solving capabilities.`,
    '',
    `I would welcome the opportunity to bring my analytical mindset, practical problem-solving skills, and commitment to continuous improvement to ${job.company}. Thank you for considering my application. I look forward to the opportunity to discuss how my experience and abilities align with your requirements.`,
    '',
    'Sincerely,',
    name,
  ].join('\n');

  const coldEmailSubject = `Application: ${job.title} at ${job.company} — ${name}`;
  const personalizedColdEmail = [
    greeting,
    '',
    `I hope you are having a great week. I just applied for the ${job.title} role at ${job.company} and wanted to share my tailored CV briefly.`,
    '',
    isSales
      ? `I bring 5+ years of experience working between business and tech teams at Prothom Alo, bdnews24.com, and Walton Digi-Tech — turning operational bottlenecks into clear reporting, faster decisions, and reliable execution.`
      : `I bring 5+ years of experience across Prothom Alo, bdnews24.com, and Walton Digi-Tech in SQL reporting, Python automation, Node.js/REST APIs, and enterprise systems support.`,
    '',
    `Relevant fit: ${skillHighlight}.`,
    `Portfolio: ${portfolio} | LinkedIn: ${linkedin}`,
    `Direct Phone: ${phone}`,
    '',
    `Would you be open to a quick 10-minute call this week?`,
    '',
    name,
    [
      phone ? 'Chat on WhatsApp' : '',
      linkedin ? 'LinkedIn' : '',
      portfolio ? 'Portfolio' : '',
    ]
      .filter(Boolean)
      .join(' | '),
  ].join('\n');

  const portalPitch = isSales
    ? `I bring 5+ years at Prothom Alo, bdnews24.com, and Walton Digi-Tech collaborating directly with business stakeholders, solving operational bottlenecks, and driving structured execution using data and clear communication. I am eager to contribute to ${job.company}'s ${job.title} targets immediately.`
    : `With 5+ years at Prothom Alo, bdnews24.com, and Walton Digi-Tech, I specialize in ${skillHighlight}, resolving production issues fast, and keeping enterprise workflows reliable. I am excited to add immediate value to ${job.company} as ${job.title}.`;

  const chatOrCallScript = `Hi ${job.recruiterName || `${job.company} HR team`}, this is ${name}. I just applied for the ${job.title} role at ${job.company}. I have 5+ years of experience at Prothom Alo, bdnews24.com, and Walton Digi-Tech (${isSales ? 'stakeholder coordination, reporting & problem-solving' : skillHighlight}). Is there a quick 5-minute window to discuss how I can help your team? My CV & portfolio: ${portfolio} | ${phone}`;

  const followUpScript = `${greeting}\n\nI wanted to kindly follow up on my application for the ${job.title} role at ${job.company}. I remain very interested and would love to know the next step in your hiring process.\n\nPlease feel free to call or WhatsApp me anytime at ${phone}.\n\nBest regards,\n${name}`;

  const actionTip = job.recruiterEmail
    ? `প্রথমে আপনার মূল পোর্টফোলিও সিভি (অথবা চাইলে এডিট করা তৈরিকৃত সিভি) বেছে নিন, তারপর পোর্টালে আবেদন করেই ${job.recruiterEmail} ঠিকানায় সরাসরি ইমেইল পাঠান।`
    : job.applyInstructions
      ? `সার্কুলারের আবেদন নির্দেশনা মেনে প্রথমে আপনার পছন্দের সিভি (মূল অগ্রাধিকার: পোর্টফোলিও সিভি) প্রস্তুত রাখুন, তারপর ওয়েব লিংকে গিয়ে আবেদন করুন।`
      : `আগে ঠিক করুন কোন সিভি পাঠাবেন (মূল অগ্রাধিকার: পোর্টফোলিও সিভি), প্রয়োজনে তৈরিকৃত সিভি বা কভার লেটার এডিট করে সেভ করুন। এরপর লিংক কপি করে বা ব্রাউজার বাটনে ক্লিক করে ওয়েবে খুলুন।`;

  return {
    recommendedCvFilename: `${namePart}_CV_${companyPart}_${rolePart}.pdf`,
    recommendedCoverLetterFilename: `${namePart}_CoverLetter_${companyPart}_${rolePart}.pdf`,
    personalizedCvText,
    personalizedCoverLetter,
    personalizedColdEmail,
    coldEmailSubject,
    portalPitch,
    chatOrCallScript,
    followUpScript,
    actionTip,
    generatedAt: new Date().toISOString(),
    generatedBy: 'template',
    selectedCvSource: 'portfolio',
  };
}

async function fetchBdjobsJobDetailsApi(jobId: string): Promise<Partial<JobListing>> {
  const apiUrl = `https://api.bdjobs.com/Jobs/api/JobSubsystem/jobDetails?jobId=${encodeURIComponent(
    jobId
  )}`;
  const res = await fetchWithTimeout(
    apiUrl,
    {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json',
        Referer: 'https://bdjobs.com/',
        Origin: 'https://bdjobs.com',
      },
    },
    6500
  );
  if (!res || !res.ok) return {};
  const payload = (await res.json().catch(() => null)) as {
    data?: Array<Record<string, any>>;
  } | null;
  const d = payload?.data?.[0];
  if (!d || d.JobFound === 'False') return {};

  const rawDesc = stripHtmlClean(String(d.JobDescription || ''));
  const rawEdu = stripHtmlClean(String(d.EducationRequirements || ''));
  const rawAddReq = stripHtmlClean(String(d.AdditionJobRequirements || ''));
  const rawSkills = stripHtmlClean(
    `${d.SkillsRequired || ''} ${d.SuggestedSkills || ''}`
  );
  const rawApplyInst = stripHtmlClean(String(d.ApplyInstruction || ''));
  const rawContext = stripHtmlClean(String(d.Context || ''));
  const rawExp = stripHtmlClean(String(d.experience || ''));

  const hideAddress = String(d.CompanyHideAddress || '').toLowerCase() === 'true';
  const companyAddress =
    !hideAddress && d.CompanyAddress ? stripHtmlClean(String(d.CompanyAddress)) : undefined;

  let companyWebsite: string | undefined;
  const rawWeb = String(d.CompanyWeb || '').trim();
  if (rawWeb && rawWeb !== '-' && !/bdjobs\.com/i.test(rawWeb)) {
    companyWebsite = /^https?:\/\//i.test(rawWeb) ? rawWeb : `https://${rawWeb}`;
  }

  const companyBusiness = d.CompanyBusiness
    ? stripHtmlClean(String(d.CompanyBusiness))
    : undefined;

  const emailPool = `${d.ApplyEmail || ''} ${d.JobAppliedEmail || ''} ${rawApplyInst} ${rawDesc}`;
  const phonePool = `${d.MobileNo || ''} ${rawApplyInst} ${rawDesc}`;
  const contacts = extractContactDetails(
    `${emailPool} ${phonePool}`,
    String(d.CompnayName || d.CompanyNameENG || '')
  );

  const reqParts: string[] = [];
  if (rawEdu) reqParts.push(`Education: ${rawEdu}`);
  if (rawExp) reqParts.push(`Experience: ${rawExp}`);
  if (rawAddReq) reqParts.push(rawAddReq);
  if (rawContext) reqParts.push(rawContext);

  const extractedSkills = extractSkillsFromText(`${d.JobTitle || ''} ${rawSkills} ${rawDesc}`);
  const minSal = Number(d.JobSalaryMinSalary || 0) || null;
  const maxSal = Number(d.JobSalaryMaxSalary || 0) || null;

  const bdTitle = d.JobTitle ? stripHtmlClean(String(d.JobTitle)) : undefined;
  const bdCompany =
    d.CompnayName || d.CompanyNameENG
      ? stripHtmlClean(String(d.CompnayName || d.CompanyNameENG))
      : undefined;
  const bdLocation = d.JobLocation ? stripHtmlClean(String(d.JobLocation)) : undefined;

  return {
    title: bdTitle,
    company: bdCompany,
    location: bdLocation,
    description: rawDesc || undefined,
    requirements: reqParts.join('\n') || undefined,
    applyInstructions: rawApplyInst || undefined,
    deadline: d.Deadline ? stripHtmlClean(String(d.Deadline)) : undefined,
    companyAddress,
    companyWebsite,
    companyBusiness,
    recruiterEmail: contacts.recruiterEmail,
    recruiterPhone: contacts.recruiterPhone,
    companyLinkedinUrl: contacts.companyLinkedinUrl,
    recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
    salaryMin: minSal,
    salaryMax: maxSal,
    requiredSkills: extractedSkills.length > 0 ? extractedSkills.slice(0, 10) : undefined,
  };
}

async function enrichJobFromUrl(job: JobListing): Promise<Partial<JobListing>> {
  // Fast, official path for Bdjobs listings — returns full description, address, website, apply instructions, and HR email/phone!
  const bdIdMatch =
    job.source === 'Bdjobs Live'
      ? job.externalId.match(/(\d+)/)
      : job.applyUrl.match(/bdjobs\.com\/h\/details\/(\d+)/i);

  let bdDetails: Partial<JobListing> = {};
  if (bdIdMatch?.[1]) {
    bdDetails = await fetchBdjobsJobDetailsApi(bdIdMatch[1]);
    // If we found a website on Bdjobs API and still miss email/phone, probe the company site in parallel (fast)
    if (bdDetails.companyWebsite && (!bdDetails.recruiterEmail || !bdDetails.recruiterPhone)) {
      const cleanBase = bdDetails.companyWebsite.replace(/\/+$/, '');
      const probeUrls = [cleanBase, `${cleanBase}/contact`, `${cleanBase}/contact-us`];
      const probeResults = await Promise.all(
        probeUrls.map(async (pUrl) => {
          const siteRes = await fetchWithTimeout(
            pUrl,
            { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' } },
            2500
          );
          if (!siteRes || !siteRes.ok) return '';
          return (await siteRes.text()) || '';
        })
      );
      for (const siteHtml of probeResults) {
        if (bdDetails.recruiterEmail && bdDetails.recruiterPhone) break;
        if (!siteHtml) continue;
        const sMailto = Array.from(
          siteHtml.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)
        ).map((m) => m[1]);
        const sTel = Array.from(siteHtml.matchAll(/tel:([+\d][\d\s-]{6,18})/gi)).map((m) => m[1]);
        const sPlain = stripHtmlClean(
          siteHtml.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
        ).slice(0, 12000);
        const siteContacts = extractContactDetails(
          `${sMailto.join(' ')} ${sTel.join(' ')} ${sPlain}`,
          job.company,
          bdDetails.companyLinkedinUrl
        );
        bdDetails = {
          ...bdDetails,
          recruiterEmail: bdDetails.recruiterEmail || siteContacts.recruiterEmail,
          recruiterPhone: bdDetails.recruiterPhone || siteContacts.recruiterPhone,
          companyLinkedinUrl: bdDetails.companyLinkedinUrl || siteContacts.companyLinkedinUrl,
          recruiterLinkedinUrl: bdDetails.recruiterLinkedinUrl || siteContacts.recruiterLinkedinUrl,
        };
      }
    }
    if (Object.keys(bdDetails).length > 0) {
      return {
        ...bdDetails,
        title: job.title || bdDetails.title,
        company: job.company || bdDetails.company,
        location: job.location || bdDetails.location,
        salaryMin: bdDetails.salaryMin ?? job.salaryMin,
        salaryMax: bdDetails.salaryMax ?? job.salaryMax,
        requiredSkills:
          bdDetails.requiredSkills && bdDetails.requiredSkills.length > 0
            ? Array.from(new Set([...job.requiredSkills, ...bdDetails.requiredSkills])).slice(0, 10)
            : job.requiredSkills,
        recruiterEmail: bdDetails.recruiterEmail || job.recruiterEmail,
        recruiterPhone: bdDetails.recruiterPhone || job.recruiterPhone,
        companyWebsite: bdDetails.companyWebsite || job.companyWebsite,
        companyAddress: bdDetails.companyAddress || job.companyAddress,
        companyBusiness: bdDetails.companyBusiness || job.companyBusiness,
        description: bdDetails.description || job.description,
      };
    }
  }

  const isLinkedIn = job.applyUrl.includes('linkedin.com/jobs/view');
  const fetchUrl = isLinkedIn
    ? `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.externalId}`
    : job.applyUrl;

  const res = await fetchWithTimeout(
    fetchUrl,
    {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    },
    6000
  );
  if (!res || !res.ok) return {};
  const html = await res.text();
  if (!html) return {};

  const descSection =
    html.match(/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
    html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i)?.[1] ||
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

  // Extract mailto/tel links explicitly too
  const mailtoList = Array.from(
    html.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)
  ).map((m) => m[1]);
  const telList = Array.from(html.matchAll(/tel:([+\d][\d\s-]{6,18})/gi)).map((m) => m[1]);

  // Extract company address from JSON-LD if present
  let companyAddress = job.companyAddress;
  const addrMatch = html.match(/"streetAddress"\s*:\s*"([^"]{5,160})"/i);
  if (addrMatch?.[1]) {
    companyAddress = cleanMojibake(addrMatch[1]);
  }

  let companyWebsite = job.companyWebsite || extractCompanyWebsiteFromHtml(html, job.applyUrl);

  let contacts = extractContactDetails(
    `${mailtoList.join(' ')} ${telList.join(' ')} ${plainDesc}`,
    job.company,
    companyLiMatch?.[0] || job.companyLinkedinUrl
  );

  // Second hop: if we discovered a real company website and still lack email or phone, check homepage & /contact
  if (companyWebsite && (!contacts.recruiterEmail || !contacts.recruiterPhone)) {
    const cleanBase = companyWebsite.replace(/\/+$/, '');
    const probeUrls = [cleanBase, `${cleanBase}/contact`, `${cleanBase}/contact-us`];
    for (const pUrl of probeUrls) {
      if (contacts.recruiterEmail && contacts.recruiterPhone) break;
      const siteRes = await fetchWithTimeout(
        pUrl,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            Accept: 'text/html',
          },
        },
        3500
      );
      if (!siteRes || !siteRes.ok) continue;
      const siteHtml = await siteRes.text();
      if (!siteHtml) continue;
      const sMailto = Array.from(
        siteHtml.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)
      ).map((m) => m[1]);
      const sTel = Array.from(siteHtml.matchAll(/tel:([+\d][\d\s-]{6,18})/gi)).map((m) => m[1]);
      const sPlain = cleanMojibake(siteHtml.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).slice(0, 12000);
      const siteContacts = extractContactDetails(
        `${sMailto.join(' ')} ${sTel.join(' ')} ${sPlain}`,
        job.company,
        contacts.companyLinkedinUrl
      );
      contacts = {
        recruiterEmail: contacts.recruiterEmail || siteContacts.recruiterEmail,
        recruiterPhone: contacts.recruiterPhone || siteContacts.recruiterPhone,
        companyLinkedinUrl: contacts.companyLinkedinUrl || siteContacts.companyLinkedinUrl,
        recruiterLinkedinUrl: contacts.recruiterLinkedinUrl || siteContacts.recruiterLinkedinUrl,
      };
    }
  }

  const extraSkills = extractSkillsFromText(`${job.title} ${plainDesc}`);
  const sal =
    job.salaryMin || job.salaryMax ? { min: job.salaryMin, max: job.salaryMax } : parseSalaryFromText(plainDesc);

  return {
    description: plainDesc.length > job.description.length ? plainDesc.slice(0, 1800) : job.description,
    requiredSkills: extraSkills.length > 0 ? Array.from(new Set([...job.requiredSkills, ...extraSkills])).slice(0, 10) : job.requiredSkills,
    salaryMin: sal.min,
    salaryMax: sal.max,
    companyWebsite,
    companyAddress,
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

  const queryTerms = [
    ...(includeSalesMarketing ? ['Sales', 'Marketing', 'Business Development'] : []),
    'IT Support Network',
    'Software Engineer',
  ].slice(0, 5);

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
        7500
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

        let title = cleanMojibake(titleMatch[1].replace(/<[^>]+>/g, ''));
        let company = cleanMojibake(companyMatch[1].replace(/<[^>]+>/g, ''));
        const loc = locMatch
          ? cleanMojibake(locMatch[1].replace(/<[^>]+>/g, ''))
          : location || 'Dhaka, Bangladesh';

        let applyUrl = sanitizeJobUrl(linkMatch[1].trim());
        if (!applyUrl) continue;

        // If LinkedIn listing is a Bdjobs.com syndication, extract direct Bdjobs link & real employer
        const bdRepostMatch = title.match(/^(.*?)\s*-\s*For\s+(.*?)\s*-\s*Job\s*ID\s*:\s*(\d+)/i);
        if (bdRepostMatch) {
          title = cleanMojibake(bdRepostMatch[1]);
          company = cleanMojibake(bdRepostMatch[2]);
          applyUrl = `https://bdjobs.com/h/details/${bdRepostMatch[3]}`;
        }

        const roleCategory = classifyRole(title, term, includeSalesMarketing);
        if (!roleCategory) continue;

        const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${loc}`)
          ? 'Remote'
          : /hybrid/i.test(`${title} ${loc}`)
            ? 'Hybrid'
            : 'On-site';

        if (!isLocationCompatible(loc, location, workMode)) continue;

        const idNumMatch = linkMatch[1].trim().match(/(\d+)(?:\/)?$/);
        const externalId = bdRepostMatch
          ? `bd_${bdRepostMatch[3]}`
          : idNumMatch
            ? idNumMatch[1]
            : `${Date.now()}_${rawCards.length}`;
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
          source: bdRepostMatch ? 'Bdjobs Live' : 'LinkedIn Feed',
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
    ...(includeSalesMarketing
      ? ['Sales', 'Marketing', 'Business Development', 'Corporate Sales', 'Key Account']
      : []),
    'IT Support',
    'Networking',
    'Network Engineer',
    'Software',
  ];

  const allItems: JobListing[] = [];

  const requests = keywords.flatMap((kw) => [
    { kw, pg: 1 },
    ...(kw === 'Sales' || kw === 'Marketing' || kw === 'Business Development' ? [{ kw, pg: 2 }] : []),
  ]);

  await Promise.all(
    requests.map(async ({ kw, pg }) => {
      const url = `https://api.bdjobs.com/Jobs/api/JobSearch/GetJobSearch?keyword=${encodeURIComponent(
        kw
      )}&isPro=1&pg=${pg}`;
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
        if (!item.Jobid) continue;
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
        const applyUrl = sanitizeJobUrl(`https://bdjobs.com/h/details/${item.Jobid}`);
        if (!applyUrl) continue;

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
          applyUrl,
          source: 'Bdjobs Live',
          easyApply: Boolean(item.OnlineJob),
          postedAt: safeIsoDate(item.publishDate, nowIso),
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
  return Array.from(uniqueMap.values())
    .sort((a, b) => {
      const catA = a.roleCategory === 'Sales & Marketing' ? 0 : 1;
      const catB = b.roleCategory === 'Sales & Marketing' ? 0 : 1;
      if (catA !== catB) return catA - catB;
      return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
    })
    .slice(0, 60);
}

async function fetchSkillJobsLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  try {
    const res = await fetchWithTimeout(
      'https://skill.jobs/browse-jobs',
      { headers: { 'User-Agent': 'Mozilla/5.0' } },
      9000
    );
    if (!res || !res.ok) return [];
    const html = await res.text();
    const discoveredPaths = Array.from(
      new Set([...html.matchAll(/\/jobs\/([a-z0-9-]+-[A-Za-z0-9]{6,10})/g)].map((m) => m[0]))
    );

    const candidatePaths = discoveredPaths.filter((relPath) => {
      const slugTitle = relPath
        .replace(/^\/jobs\//i, '')
        .replace(/-[A-Za-z0-9]{6,10}$/, '')
        .replace(/-/g, ' ');
      return classifyRole(slugTitle, '', includeSalesMarketing) !== null;
    });

    const parsed: JobListing[] = [];
    await Promise.all(
      candidatePaths.slice(0, 12).map(async (relPath) => {
        const fullUrl = sanitizeJobUrl(`https://skill.jobs${relPath}`);
        if (!fullUrl) return;
        const detailRes = await fetchWithTimeout(
          fullUrl,
          { headers: { 'User-Agent': 'Mozilla/5.0' } },
          9000
        );
        if (!detailRes || !detailRes.ok) return;
        const detailHtml = await detailRes.text();

        let jobLd: Record<string, any> | null = null;
        const ldBlocks = [
          ...detailHtml.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi),
        ];
        for (const blk of ldBlocks) {
          try {
            const candidate = JSON.parse(blk[1]);
            if (candidate && candidate['@type'] === 'JobPosting') {
              jobLd = candidate;
              break;
            }
          } catch {
            // continue checking next ld+json block
          }
        }

        const fallbackTitle = cleanMojibake(
          detailHtml.match(/<title>([^<]+)<\/title>/i)?.[1]?.split(' at ')?.[0] ||
            relPath.replace(/^\/jobs\//i, '').replace(/-[A-Za-z0-9]{6,10}$/, '').replace(/-/g, ' ')
        );
        const title = cleanMojibake(String(jobLd?.title || fallbackTitle));
        const company = cleanMojibake(
          String(
            jobLd?.hiringOrganization?.name ||
              detailHtml.match(/<title>[^<]+ at ([^|]+)/i)?.[1] ||
              'Skill.jobs Employer'
          )
        );
        const loc = cleanMojibake(
          String(
            jobLd?.jobLocation?.address?.addressLocality ||
              jobLd?.jobLocation?.address?.addressRegion ||
              detailHtml.match(/<title>[^|]+\|\s*([^|]+)\|/i)?.[1] ||
              'Dhaka, Bangladesh'
          )
        );
        const plainDesc = cleanMojibake(
          String(jobLd?.description || '')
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

        const ldSalMin = Number(jobLd?.baseSalary?.value?.minValue || jobLd?.baseSalary?.value?.value || 0);
        const ldSalMax = Number(jobLd?.baseSalary?.value?.maxValue || ldSalMin || 0);
        const sal =
          ldSalMin >= 10000
            ? { min: ldSalMin, max: ldSalMax >= ldSalMin ? ldSalMax : ldSalMin, currency: 'BDT' as const }
            : parseSalaryFromText(plainDesc);

        const skills = extractSkillsFromText(`${title} ${plainDesc}`);
        const fallbackSkills =
          roleCategory === 'Sales & Marketing'
            ? ['B2B Sales', 'Digital Marketing', 'Lead Generation', 'Client Relationship']
            : ['IT Operations', 'JavaScript', 'SQL', 'REST API'];

        const contacts = extractContactDetails(plainDesc, company);
        const slugId = relPath.split('/').pop() || `${Date.now()}_${parsed.length}`;

        parsed.push({
          id: `skilljobs_${slugId}`,
          externalId: slugId,
          title,
          company,
          location: loc.toLowerCase().includes('bangladesh') ? loc : `${loc}, Bangladesh`,
          workMode,
          roleCategory,
          salaryMin: sal.min,
          salaryMax: sal.max,
          salaryCurrency: sal.currency || 'BDT',
          requiredSkills: skills.length > 0 ? skills.slice(0, 8) : fallbackSkills,
          description: plainDesc.slice(0, 700) || `${company} — ${title} (${loc})`,
          applyUrl: fullUrl,
          source: 'SkillJobs BD',
          easyApply: true,
          postedAt: safeIsoDate(jobLd?.datePosted, nowIso),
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

async function fetchNextjobzLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  try {
    const pages = [
      ...(includeSalesMarketing
        ? [
            'https://nextjobz.com.bd/jobs?search=Sales',
            'https://nextjobz.com.bd/jobs?search=Marketing',
            'https://nextjobz.com.bd/jobs?search=Business%20Development',
          ]
        : []),
      'https://nextjobz.com.bd/jobs',
      'https://nextjobz.com.bd/jobs?page=2',
      'https://nextjobz.com.bd/jobs?search=IT',
      'https://nextjobz.com.bd/jobs?search=Network',
      'https://nextjobz.com.bd/jobs?search=Software',
    ];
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
      candidatePaths.slice(0, 18).map(async (relPath) => {
        const fullUrl = sanitizeJobUrl(`https://nextjobz.com.bd${relPath}`);
        if (!fullUrl) return;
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
          postedAt: safeIsoDate(ld?.datePosted, nowIso),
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

        const cleanUrl = sanitizeJobUrl(String(item.url || ''));
        if (!cleanUrl) continue;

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
          applyUrl: cleanUrl,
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

    const cleanUrl = sanitizeJobUrl(String(item.url || item.apply_url || ''));
    if (!cleanUrl) continue;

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
      applyUrl: cleanUrl,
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
        `https://jobicy.com/api/jobs?count=50&industry=${ind}`,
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

        const cleanUrl = sanitizeJobUrl(String(item.url || ''));
        if (!cleanUrl) continue;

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
          applyUrl: cleanUrl,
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
  const topCandidates = Array.from(unique.values()).slice(0, 12);
  const verified = await Promise.all(
    topCandidates.map(async (job) => ((await verifyUrlOk(job.applyUrl)) ? job : null))
  );
  return verified.filter((j): j is JobListing => j !== null);
}

async function fetchHimalayasLiveJobs(
  includeSalesMarketing: boolean,
  targetLocation: string,
  nowIso: string
): Promise<JobListing[]> {
  const res = await fetchWithTimeout(
    'https://himalayas.app/jobs/api?limit=80',
    { headers: { 'User-Agent': 'Mozilla/5.0' } },
    5000
  );
  if (!res || !res.ok) return [];
  const data = (await res.json().catch(() => null)) as {
    jobs?: Array<Record<string, any>>;
  } | null;
  if (!data || !Array.isArray(data.jobs)) return [];

  const candidates: JobListing[] = [];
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

    const cleanUrl = sanitizeJobUrl(String(item.applicationLink || item.guid || ''));
    if (!cleanUrl) continue;

    const plainDesc = cleanMojibake(
      String(item.description || item.excerpt || '').replace(/<[^>]+>/g, ' ')
    );
    const salMin = typeof item.minSalary === 'number' && item.minSalary > 0 ? item.minSalary : null;
    const salMax = typeof item.maxSalary === 'number' && item.maxSalary > 0 ? item.maxSalary : salMin;
    const skills = extractSkillsFromText(
      `${title} ${plainDesc} ${(item.categories || []).join(' ')}`
    );
    const contacts = extractContactDetails(plainDesc, company);

    candidates.push({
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
      applyUrl: cleanUrl,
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

  // Only keep Himalayas links that actually respond cleanly (not 403/404)
  const verified = await Promise.all(
    candidates.slice(0, 14).map(async (job) => ((await verifyUrlOk(job.applyUrl)) ? job : null))
  );
  return verified.filter((j): j is JobListing => j !== null);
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
        const rawLink = rawItem.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() || '';
        const link = sanitizeJobUrl(rawLink);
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

function parseJsonLdJobPosting(html: string): any | null {
  const matches = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const candidates = Array.isArray(parsed)
        ? parsed
        : parsed?.['@graph']
          ? parsed['@graph']
          : [parsed];
      for (const item of candidates) {
        const type = item?.['@type'];
        if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) {
          return item;
        }
      }
    } catch {
      // Ignore malformed ld+json block
    }
  }
  return null;
}

async function fetchRelocateMeJobs(
  includeSalesMarketing: boolean,
  nowIso: string
): Promise<JobListing[]> {
  const ua =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
  const countries: Array<{ slug: string; region: JobRegion; label: string }> = [
    { slug: 'germany', region: 'Germany', label: 'Germany' },
    { slug: 'japan', region: 'Japan', label: 'Japan' },
  ];

  const candidateLinks: Array<{ url: string; region: JobRegion; label: string }> = [];
  await Promise.all(
    countries.map(async ({ slug, region, label }) => {
      const res = await fetchWithTimeout(
        `https://relocate.me/search?query=&country=${slug}`,
        { headers: { 'User-Agent': ua, Accept: 'text/html' } },
        8000
      );
      if (!res || !res.ok) return;
      const html = await res.text();
      const regex = new RegExp(`href="(/${slug}/[a-z0-9-]+/[a-z0-9-]+/[a-z0-9-]+)"`, 'gi');
      const seen = new Set<string>();
      for (const m of html.matchAll(regex)) {
        const rel = m[1];
        if (!seen.has(rel)) {
          seen.add(rel);
          candidateLinks.push({ url: `https://relocate.me${rel}`, region, label });
        }
        if (seen.size >= 15) break;
      }
    })
  );

  const results: JobListing[] = [];
  await Promise.all(
    candidateLinks.slice(0, 26).map(async (item) => {
      const res = await fetchWithTimeout(
        item.url,
        { headers: { 'User-Agent': ua, Accept: 'text/html' } },
        7500
      );
      if (!res || !res.ok) return;
      const html = await res.text();
      const ld = parseJsonLdJobPosting(html);
      if (!ld) return;

      const title = cleanMojibake(String(ld.title || ''));
      const company = cleanMojibake(
        String(ld.hiringOrganization?.name || item.url.split('/')[5] || 'Company')
      );
      const roleCategory = classifyRole(title, String(ld.description || ''), includeSalesMarketing, true);
      if (!roleCategory) return;

      const desc = cleanMojibake(
        String(ld.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      ).slice(0, 1200);
      const addrLocality = ld.jobLocation?.address?.addressLocality || '';
      const loc = cleanMojibake(
        [addrLocality, item.label].filter(Boolean).join(', ') || item.label
      );
      const applyUrl = sanitizeJobUrl(item.url);
      if (!applyUrl) return;

      const sal = parseSalaryFromText(`${title} ${desc}`);
      const skills = extractSkillsFromText(`${title} ${desc}`);
      const mailtoMatches = Array.from(html.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)).map(m => m[1]).join(' ');
      const contacts = extractContactDetails(`${mailtoMatches} ${desc}`, company);
      const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${loc}`)
        ? 'Remote'
        : /hybrid/i.test(`${title} ${desc.slice(0, 400)}`)
          ? 'Hybrid'
          : 'On-site';

      results.push({
        id: `relocate_${applyUrl.split('-').pop() || Math.random().toString(36).slice(2, 8)}`,
        externalId: applyUrl.split('/').pop() || applyUrl,
        title,
        company,
        location: loc,
        region: item.region,
        visaSponsorship: true,
        workMode,
        roleCategory,
        salaryMin: sal.min,
        salaryMax: sal.max,
        salaryCurrency: sal.currency || (item.region === 'Germany' ? 'EUR' : 'JPY'),
        requiredSkills:
          skills.length > 0 ? skills : ['Node.js', 'Python', 'SQL', 'REST API'],
        description: `[Visa Sponsorship] ${desc}`,
        applyUrl,
        source: 'Relocate.me',
        easyApply: false,
        postedAt: ld.datePosted ? new Date(ld.datePosted).toISOString() : nowIso,
        syncedAt: nowIso,
        recruiterEmail: contacts.recruiterEmail,
        recruiterPhone: contacts.recruiterPhone,
        companyLinkedinUrl: contacts.companyLinkedinUrl,
        recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
      });
    })
  );

  return results;
}

async function fetchBerlinStartupJobs(
  includeSalesMarketing: boolean,
  nowIso: string
): Promise<JobListing[]> {
  const feeds = [
    'https://berlinstartupjobs.com/engineering/feed/',
    'https://berlinstartupjobs.com/feed/',
  ];
  const xmlChunks = await Promise.all(
    feeds.map(async (feedUrl) => {
      const res = await fetchWithTimeout(
        feedUrl,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            Accept: 'application/rss+xml, application/xml, text/xml',
          },
        },
        8000
      );
      return res && res.ok ? res.text() : '';
    })
  );
  const items = xmlChunks.flatMap((xml) => xml.match(/<item>[\s\S]*?<\/item>/g) || []);
  const seenUrls = new Set<string>();
  const results: JobListing[] = [];

  for (const item of items.slice(0, 35)) {
    const rawTitle = cleanMojibake(
      (item.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '')
    );
    const rawLink = (item.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '').trim();
    const pubDate = (item.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '').trim();
    const rawDesc = (item.match(/<description>([\s\S]*?)<\/description>/)?.[1] || '')
      .replace(/<!\[CDATA\[|\]\]>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    const desc = cleanMojibake(rawDesc).slice(0, 1000);

    const parts = rawTitle.split(/\s*\/\/\s*/);
    const title = (parts[0] || rawTitle).trim();
    const company = (parts[1] || 'Berlin Startup').trim();
    const applyUrl = sanitizeJobUrl(rawLink);
    if (!title || !applyUrl || seenUrls.has(applyUrl)) continue;
    seenUrls.add(applyUrl);

    const roleCategory = classifyRole(title, desc, includeSalesMarketing, true);
    if (!roleCategory) continue;

    const sal = parseSalaryFromText(`${title} ${desc}`);
    const skills = extractSkillsFromText(`${title} ${desc}`);
    const contacts = extractContactDetails(desc, company);
    const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${desc.slice(0, 250)}`)
      ? 'Remote'
      : /hybrid/i.test(`${title} ${desc.slice(0, 250)}`)
        ? 'Hybrid'
        : 'On-site';

    results.push({
      id: `bsj_${Buffer.from(applyUrl).toString('base64url').slice(-12)}`,
      externalId: applyUrl,
      title,
      company,
      location: 'Berlin, Germany',
      region: 'Germany',
      visaSponsorship: /visa|relocat/i.test(desc),
      workMode,
      roleCategory,
      salaryMin: sal.min,
      salaryMax: sal.max,
      salaryCurrency: sal.currency || 'EUR',
      requiredSkills:
        skills.length > 0 ? skills : ['TypeScript', 'Python', 'SQL', 'Docker'],
      description: desc || `${company} engineering role in Berlin, Germany.`,
      applyUrl,
      source: 'BerlinStartupJobs',
      easyApply: false,
      postedAt: pubDate ? new Date(pubDate).toISOString() : nowIso,
      syncedAt: nowIso,
      recruiterEmail: contacts.recruiterEmail,
      recruiterPhone: contacts.recruiterPhone,
      companyLinkedinUrl: contacts.companyLinkedinUrl,
      recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
    });
  }

  return results;
}

async function fetchJapanDevJobs(
  includeSalesMarketing: boolean,
  nowIso: string
): Promise<JobListing[]> {
  const ua =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
  const res = await fetchWithTimeout(
    'https://japan-dev.com/jobs',
    { headers: { 'User-Agent': ua, Accept: 'text/html' } },
    8500
  );
  if (!res || !res.ok) return [];
  const html = await res.text();
  const detailPaths = Array.from(
    new Set(html.match(/\/jobs\/[a-z0-9-]+\/[a-z0-9-]+/gi) || [])
  );

  // Prioritize roles matching Shanto's core keywords (backend, node, python, sql, qa, data, full-stack, engineer, it)
  const prioritized = detailPaths.sort((a, b) => {
    const score = (p: string) =>
      /(node|python|sql|backend|full-stack|software|data|qa|it|cloud|devops|platform|security|support)/i.test(p)
        ? 0
        : 1;
    return score(a) - score(b);
  });

  const results: JobListing[] = [];
  await Promise.all(
    prioritized.slice(0, 26).map(async (rel) => {
      const fullUrl = `https://japan-dev.com${rel}`;
      const detailRes = await fetchWithTimeout(
        fullUrl,
        { headers: { 'User-Agent': ua, Accept: 'text/html' } },
        7500
      );
      if (!detailRes || !detailRes.ok) return;
      const detailHtml = await detailRes.text();
      const ld = parseJsonLdJobPosting(detailHtml);
      if (!ld) return;

      const title = cleanMojibake(String(ld.title || '')).trim();
      const companySlug = rel.split('/')[2] || 'Japan Company';
      const company = cleanMojibake(
        String(ld.hiringOrganization?.name || companySlug.replace(/-/g, ' '))
      );
      const desc = cleanMojibake(
        String(ld.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      ).slice(0, 1200);

      const roleCategory = classifyRole(title, desc, includeSalesMarketing, true);
      if (!roleCategory) return;

      const applyUrl = sanitizeJobUrl(fullUrl);
      if (!applyUrl) return;

      const locality = ld.jobLocation?.address?.addressLocality || 'Tokyo';
      const loc = `${cleanMojibake(String(locality))}, Japan`;
      const baseSal = ld.baseSalary?.value;
      const salMin =
        typeof baseSal?.minValue === 'number'
          ? baseSal.minValue
          : parseSalaryFromText(`${title} ${desc}`).min;
      const salMax =
        typeof baseSal?.maxValue === 'number'
          ? baseSal.maxValue
          : parseSalaryFromText(`${title} ${desc}`).max;
      const skills = extractSkillsFromText(`${title} ${desc}`);
      const mailtoMatches = Array.from(detailHtml.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)).map(m => m[1]).join(' ');
      const contacts = extractContactDetails(`${mailtoMatches} ${desc}`, company);
      const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${desc.slice(0, 300)}`)
        ? 'Remote'
        : /hybrid/i.test(`${title} ${desc.slice(0, 300)}`)
          ? 'Hybrid'
          : 'On-site';

      results.push({
        id: `jpdev_${rel.split('-').pop() || Math.random().toString(36).slice(2, 8)}`,
        externalId: rel,
        title,
        company,
        location: loc,
        region: 'Japan',
        visaSponsorship: /visa|sponsor|relocat|overseas|abroad/i.test(desc),
        workMode,
        roleCategory,
        salaryMin: salMin || null,
        salaryMax: salMax || null,
        salaryCurrency: ld.baseSalary?.currency || 'JPY',
        requiredSkills:
          skills.length > 0 ? skills : ['JavaScript', 'Node.js', 'Python', 'SQL'],
        description: desc,
        applyUrl,
        source: 'JapanDev',
        easyApply: false,
        postedAt: ld.datePosted ? new Date(ld.datePosted).toISOString() : nowIso,
        syncedAt: nowIso,
        recruiterEmail: contacts.recruiterEmail,
        recruiterPhone: contacts.recruiterPhone,
        companyLinkedinUrl: contacts.companyLinkedinUrl,
        recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
      });
    })
  );

  return results;
}

async function fetchDevKoreaJobs(
  includeSalesMarketing: boolean,
  nowIso: string
): Promise<JobListing[]> {
  const ua =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
  const res = await fetchWithTimeout(
    'https://www.dev-korea.com/jobs',
    { headers: { 'User-Agent': ua, Accept: 'text/html' } },
    8000
  );
  if (!res || !res.ok) return [];
  const html = await res.text();
  const detailPaths = Array.from(
    new Set(html.match(/\/jobs\/[a-z0-9-]+/gi) || [])
  ).slice(0, 10);

  const results: JobListing[] = [];
  await Promise.all(
    detailPaths.map(async (rel) => {
      const fullUrl = `https://www.dev-korea.com${rel}`;
      const detailRes = await fetchWithTimeout(
        fullUrl,
        { headers: { 'User-Agent': ua, Accept: 'text/html' } },
        7500
      );
      if (!detailRes || !detailRes.ok) return;
      const detailHtml = await detailRes.text();
      const ld = parseJsonLdJobPosting(detailHtml);
      if (!ld) return;

      const title = cleanMojibake(String(ld.title || '')).trim();
      const company = cleanMojibake(String(ld.hiringOrganization?.name || 'Korea Tech'));
      const desc = cleanMojibake(
        String(ld.description || '').replace(/<[^>]+>/g, ' ').replace(/[#*]/g, ' ').replace(/\s+/g, ' ')
      ).slice(0, 1200);
      const roleCategory = classifyRole(title, desc, includeSalesMarketing, true);
      if (!roleCategory) return;

      const applyUrl = sanitizeJobUrl(fullUrl);
      if (!applyUrl) return;

      const locality = ld.jobLocation?.address?.addressLocality || 'Seoul';
      const loc = `${cleanMojibake(String(locality))}, South Korea`;
      const skills = extractSkillsFromText(`${title} ${desc}`);
      const mailtoMatches = Array.from(detailHtml.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)).map(m => m[1]).join(' ');
      const contacts = extractContactDetails(`${mailtoMatches} ${desc}`, company);
      const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${desc.slice(0, 300)}`)
        ? 'Remote'
        : /hybrid/i.test(`${title} ${desc.slice(0, 300)}`)
          ? 'Hybrid'
          : 'On-site';

      results.push({
        id: `dk_${rel.replace(/\W+/g, '_').slice(-18)}`,
        externalId: rel,
        title,
        company,
        location: loc,
        region: 'South Korea',
        visaSponsorship: /visa|sponsor|relocat|e-7/i.test(desc),
        workMode,
        roleCategory,
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: 'KRW',
        requiredSkills:
          skills.length > 0 ? skills : ['Node.js', 'Python', 'SQL', 'REST API'],
        description: desc,
        applyUrl,
        source: 'DevKorea',
        easyApply: false,
        postedAt: ld.datePosted ? new Date(ld.datePosted).toISOString() : nowIso,
        syncedAt: nowIso,
        recruiterEmail: contacts.recruiterEmail,
        recruiterPhone: contacts.recruiterPhone,
        companyLinkedinUrl: contacts.companyLinkedinUrl,
        recruiterLinkedinUrl: contacts.recruiterLinkedinUrl,
      });
    })
  );

  return results;
}

async function fetchLinkedInGlobalJobs(
  includeSalesMarketing: boolean,
  nowIso: string
): Promise<JobListing[]> {
  const targets: Array<{
    location: string;
    region: JobRegion;
    keywords: string;
    currency: string;
  }> = [
    {
      location: 'Germany',
      region: 'Germany',
      keywords: 'Software Engineer visa sponsorship',
      currency: 'EUR',
    },
    {
      location: 'Germany',
      region: 'Germany',
      keywords: 'Backend Developer Node Python SQL',
      currency: 'EUR',
    },
    {
      location: 'Japan',
      region: 'Japan',
      keywords: 'Software Engineer English',
      currency: 'JPY',
    },
    {
      location: 'Japan',
      region: 'Japan',
      keywords: 'Backend Developer Python SQL Node',
      currency: 'JPY',
    },
    {
      location: 'South Korea',
      region: 'South Korea',
      keywords: 'Software Engineer English',
      currency: 'KRW',
    },
    {
      location: 'South Korea',
      region: 'South Korea',
      keywords: 'Backend Developer Node Python',
      currency: 'KRW',
    },
    {
      location: 'China',
      region: 'China',
      keywords: 'Software Engineer English',
      currency: 'CNY',
    },
    {
      location: 'China',
      region: 'China',
      keywords: 'Backend Engineer Python SQL',
      currency: 'CNY',
    },
  ];

  const all: JobListing[] = [];
  await Promise.all(
    targets.map(async (target) => {
      const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(
        target.keywords
      )}&location=${encodeURIComponent(target.location)}&start=0`;

      const res = await fetchWithTimeout(
        url,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'text/html',
          },
        },
        8000
      );
      if (!res || !res.ok) return;
      const html = await res.text();
      const cards = html.split('<li').slice(1, 18);

      for (const card of cards) {
        const titleMatch = card.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/);
        const companyMatch = card.match(
          /base-search-card__subtitle[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/
        );
        const companyUrlMatch = card.match(
          /href="(https:\/\/[a-z0-9-]+\.linkedin\.com\/company\/[^"?]+)"/i
        );
        const locMatch = card.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/);
        const linkMatch = card.match(
          /href="(https:\/\/[a-z0-9-]+\.linkedin\.com\/jobs\/view\/[^"?]+)/
        );
        const timeMatch = card.match(/datetime="([^"]+)"/);

        if (!titleMatch || !companyMatch || !linkMatch) continue;
        const title = cleanMojibake(titleMatch[1].replace(/<[^>]+>/g, ''));
        const company = cleanMojibake(companyMatch[1].replace(/<[^>]+>/g, ''));
        const loc = locMatch
          ? cleanMojibake(locMatch[1].replace(/<[^>]+>/g, ''))
          : target.location;
        const applyUrl = sanitizeJobUrl(linkMatch[1].trim());
        if (!applyUrl) continue;

        const roleCategory = classifyRole(title, target.keywords, includeSalesMarketing, true);
        if (!roleCategory) continue;

        const idNumMatch = applyUrl.match(/(\d+)(?:\/)?$/);
        const externalId = idNumMatch ? idNumMatch[1] : `${target.region}_${all.length}`;
        const sal = parseSalaryFromText(title);
        const skills = extractSkillsFromText(`${title} Node.js Python SQL REST API`);
        const contacts = extractContactDetails(card, company, companyUrlMatch?.[1]);
        const workMode: Exclude<WorkMode, 'Any'> = /remote/i.test(`${title} ${loc}`)
          ? 'Remote'
          : /hybrid/i.test(`${title} ${loc}`)
            ? 'Hybrid'
            : 'On-site';

        all.push({
          id: `li_global_${target.region.replace(/\s+/g, '').toLowerCase()}_${externalId}`,
          externalId,
          title,
          company,
          location: loc,
          region: target.region,
          visaSponsorship: /visa|sponsor|relocat|english/i.test(`${title} ${target.keywords}`),
          workMode,
          roleCategory,
          salaryMin: sal.min,
          salaryMax: sal.max,
          salaryCurrency: sal.currency || target.currency,
          requiredSkills:
            skills.length > 0 ? skills : ['Node.js', 'Python', 'SQL', 'REST API'],
          description: `${company} — ${title} (${loc}) live LinkedIn ${target.region} listing.`,
          applyUrl,
          source: 'LinkedIn Global',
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

  return all;
}

async function syncAllLiveJobs(
  store: StoreData,
  opts?: {
    query?: string;
    location?: string;
    sources?: JobSource[];
    includeSalesMarketing?: boolean;
  }
): Promise<{ store: StoreData; addedCount: number; skippedSources: string[]; updatedSources: string[] }> {
  const keywords = String(opts?.query ?? store.profile.targetQuery);
  const location = String(opts?.location ?? store.profile.targetLocation ?? 'Dhaka, Bangladesh');
  const includeSalesMarketing =
    opts?.includeSalesMarketing ?? store.profile.includeSalesMarketing ?? true;

  const requestedSources: JobSource[] =
    Array.isArray(opts?.sources) && opts.sources.length > 0
      ? opts.sources.filter((s) => s !== 'Arbeitnow Live')
      : store.profile.enabledSources?.length
        ? store.profile.enabledSources.filter((s) => s !== 'Arbeitnow Live')
        : DEFAULT_ENABLED_SOURCES;

  const enabledSet = new Set<JobSource>(requestedSources);
  const nowIso = new Date().toISOString();

  const sourceFetchers: Array<{ source: JobSource; promise: Promise<JobListing[]> }> = [];
  if (enabledSet.has('Bdjobs Live')) {
    sourceFetchers.push({ source: 'Bdjobs Live', promise: fetchBdjobsLiveJobs(includeSalesMarketing, location, nowIso) });
  }
  if (enabledSet.has('SkillJobs BD')) {
    sourceFetchers.push({ source: 'SkillJobs BD', promise: fetchSkillJobsLiveJobs(includeSalesMarketing, location, nowIso) });
  }
  if (enabledSet.has('Nextjobz BD')) {
    sourceFetchers.push({ source: 'Nextjobz BD', promise: fetchNextjobzLiveJobs(includeSalesMarketing, location, nowIso) });
  }
  if (enabledSet.has('LinkedIn Feed')) {
    sourceFetchers.push({ source: 'LinkedIn Feed', promise: fetchLinkedInGuestJobs(keywords, location, includeSalesMarketing, nowIso) });
  }
  if (enabledSet.has('LinkedIn Global')) {
    sourceFetchers.push({ source: 'LinkedIn Global', promise: fetchLinkedInGlobalJobs(includeSalesMarketing, nowIso) });
  }
  if (enabledSet.has('Relocate.me')) {
    sourceFetchers.push({ source: 'Relocate.me', promise: fetchRelocateMeJobs(includeSalesMarketing, nowIso) });
  }
  if (enabledSet.has('BerlinStartupJobs')) {
    sourceFetchers.push({ source: 'BerlinStartupJobs', promise: fetchBerlinStartupJobs(includeSalesMarketing, nowIso) });
  }
  if (enabledSet.has('JapanDev')) {
    sourceFetchers.push({ source: 'JapanDev', promise: fetchJapanDevJobs(includeSalesMarketing, nowIso) });
  }
  if (enabledSet.has('DevKorea')) {
    sourceFetchers.push({ source: 'DevKorea', promise: fetchDevKoreaJobs(includeSalesMarketing, nowIso) });
  }
  if (enabledSet.has('Remotive Live')) {
    sourceFetchers.push({ source: 'Remotive Live', promise: fetchRemotiveLiveJobs(includeSalesMarketing, location, nowIso) });
  }
  if (enabledSet.has('RemoteOK Live')) {
    sourceFetchers.push({ source: 'RemoteOK Live', promise: fetchRemoteOkLiveJobs(includeSalesMarketing, location, nowIso) });
  }
  if (enabledSet.has('Jobicy Live')) {
    sourceFetchers.push({ source: 'Jobicy Live', promise: fetchJobicyLiveJobs(includeSalesMarketing, location, nowIso) });
  }
  if (enabledSet.has('Himalayas Live')) {
    sourceFetchers.push({ source: 'Himalayas Live', promise: fetchHimalayasLiveJobs(includeSalesMarketing, location, nowIso) });
  }
  if (enabledSet.has('WeWorkRemotely Live')) {
    sourceFetchers.push({ source: 'WeWorkRemotely Live', promise: fetchWeWorkRemotelyLiveJobs(includeSalesMarketing, location, nowIso) });
  }

  const settled = await Promise.allSettled(sourceFetchers.map((entry) => entry.promise));

  const prevById = new Map<string, JobListing>();
  for (const existing of store.jobs) {
    prevById.set(existing.id, existing);
  }

  const importedJobs = store.jobs.filter((j) => j.source === 'Imported URL');
  const mergedMap = new Map<string, JobListing>();
  const updatedSources: string[] = [];
  const skippedSources: string[] = [];

  for (let i = 0; i < sourceFetchers.length; i++) {
    const src = sourceFetchers[i].source;
    const result = settled[i];
    const freshJobs = result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : [];

    if (freshJobs.length > 0) {
      updatedSources.push(src);
      for (const j of freshJobs) {
        const prev = prevById.get(j.id);
        mergedMap.set(j.id, {
          ...j,
          region: j.region || inferJobRegion(j.location, j.source),
          ...(prev?.preparedKit ? { preparedKit: prev.preparedKit } : {}),
        });
      }
    } else {
      // Preserve previously fetched jobs for this source when temporarily rate-limited or unreachable (e.g. HTTP 429)
      const prevForSource = store.jobs.filter((j) => j.source === src);
      if (prevForSource.length > 0) {
        skippedSources.push(src);
        for (const oldJob of prevForSource) {
          mergedMap.set(oldJob.id, oldJob);
        }
      }
    }
  }

  for (const imp of importedJobs) {
    mergedMap.set(imp.id, imp);
  }

  let addedCount = 0;
  for (const id of mergedMap.keys()) {
    if (!prevById.has(id)) addedCount++;
  }

  const mergedJobs = Array.from(mergedMap.values()).sort((a, b) => {
    const bdA = a.region === 'Bangladesh' ? 0 : 1;
    const bdB = b.region === 'Bangladesh' ? 0 : 1;
    if (bdA !== bdB) return bdA - bdB;
    const catA = a.roleCategory === 'Sales & Marketing' ? 0 : 1;
    const catB = b.roleCategory === 'Sales & Marketing' ? 0 : 1;
    if (catA !== catB) return catA - catB;
    return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
  });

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
  return { store, addedCount, skippedSources, updatedSources };
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');
const PRIVATE_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');

let cachedFirebaseProjectId: string | null = null;
let cachedCerts: Record<string, string> = {};
let cachedCertsExpiryMs = 0;

function getFirebaseProjectId(): string {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8'));
    if (typeof raw?.projectId === 'string' && raw.projectId.trim()) {
      const pid = raw.projectId.trim();
      cachedFirebaseProjectId = pid;
      return pid;
    }
  } catch {
    // Fallback below
  }
  return process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0288594606';
}

function getAllowedOwnerEmail(): string {
  return (process.env.ALLOWED_OWNER_EMAIL || 'istiak2426@gmail.com').trim().toLowerCase();
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < cachedCertsExpiryMs && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Could not fetch Google auth certificates.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 300;
  cachedCerts = certs;
  cachedCertsExpiryMs = Date.now() + maxAgeSec * 1000;
  return certs;
}

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

async function verifyFirebaseIdToken(
  token: string
): Promise<{ uid: string; email: string; emailVerified: boolean; name: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  let certs = await getFirebasePublicCerts();
  let cert = certs[header.kid];
  if (!cert) {
    // Refresh once in case keys rotated
    cachedCertsExpiryMs = 0;
    certs = await getFirebasePublicCerts();
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValid = verifier.verify(cert, base64UrlToBuffer(sigB64));
  if (!isValid) {
    throw new Error('Invalid token signature.');
  }

  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as {
    iss?: string;
    aud?: string;
    exp?: number;
    iat?: number;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Invalid token issuer.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Invalid token audience.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Invalid token issued-at time.');
  }

  return {
    uid: payload.sub,
    email: (payload.email || '').trim().toLowerCase(),
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name.trim() : '',
  };
}

async function requireAuthenticatedUser(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'এই তথ্য দেখতে অনুগ্রহ করে আগে সাইন ইন করুন।' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'এই তথ্য দেখতে অনুগ্রহ করে আগে সাইন ইন করুন।' });
    return;
  }
  try {
    const claims = await verifyFirebaseIdToken(token);
    if (!claims.emailVerified || !claims.email) {
      res.status(403).json({
        error: 'অনুগ্রহ করে যাচাইকৃত Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
      });
      return;
    }

    const isOwner = claims.email === getAllowedOwnerEmail();
    const userKey = isOwner
      ? 'owner'
      : crypto.createHash('sha256').update(claims.uid).digest('hex').slice(0, 32);

    const storePath = isOwner
      ? STORE_PATH
      : path.resolve(USERS_DIR, `${userKey}.json`);
    const uploadsDir = isOwner
      ? RESUMES_DIR
      : path.resolve(USERS_UPLOADS_DIR, userKey);

    if (!isOwner) {
      if (
        !storePath.startsWith(path.resolve(USERS_DIR) + path.sep) ||
        !uploadsDir.startsWith(path.resolve(USERS_UPLOADS_DIR) + path.sep)
      ) {
        res.status(403).json({ error: 'অবৈধ ব্যবহারকারী পথ।' });
        return;
      }
    }

    const ctx: UserContext = {
      uid: claims.uid,
      email: claims.email,
      name: claims.name,
      isOwner,
      userKey,
      storePath,
      uploadsDir,
    };

    userContextStorage.run(ctx, () => {
      next();
    });
  } catch {
    res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার সাইন ইন করুন।' });
  }
}

export function createApiApp(): express.Express {
  const app = express();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
  });

  app.use(express.json({ limit: '4mb' }));

  // Prevent unauthenticated direct static access to private CV / Cover Letter PDFs
  app.use('/assets/aistudio', (_req, res) => {
    res.status(401).json({ error: 'এই ফাইলটি দেখতে অনুগ্রহ করে আগে সাইন ইন করুন।' });
  });

  // Enforce verified Google login and per-user data isolation on every /api/* endpoint
  app.use('/api', requireAuthenticatedUser);

  // Authenticated download/preview route for owner master PDFs inside public/assets/aistudio
  app.get('/api/assets/:filename', (req, res) => {
    const ctx = getActiveUserContext();
    if (!ctx?.isOwner) {
      res.status(403).json({ error: 'এই ফাইলটি দেখার অনুমতি নেই।' });
      return;
    }
    const rawName = String(req.params.filename || '');
    if (!/^[A-Za-z0-9_.-]+\.pdf$/i.test(rawName)) {
      res.status(400).json({ error: 'অবৈধ ফাইলের নাম।' });
      return;
    }
    const resolved = path.resolve(PRIVATE_ASSETS_DIR, rawName);
    if (!resolved.startsWith(PRIVATE_ASSETS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'ফাইলটি পাওয়া যায়নি।' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `inline; filename="${rawName.replace(/["\r\n]/g, '_')}"`);
    res.sendFile(resolved);
  });

  app.get('/api/bootstrap', async (_req, res) => {
    const ctx = getActiveUserContext();
    const store = loadStore();
    if (store.jobs.length === 0) {
      if (ctx?.isOwner && !store.syncMeta.lastSyncedAt) {
        await syncAllLiveJobs(store);
      } else {
        const catalog = getPublicJobCatalog();
        store.jobs = catalog.jobs;
        store.syncMeta = catalog.syncMeta;
        saveStore(store);
      }
    }
    store.profile.isOwner = Boolean(ctx?.isOwner);
    if (ctx?.isOwner) {
      store.profile.onboardingCompleted = true;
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
    const ctx = getActiveUserContext();
    const store = loadStore();
    const rawPatch = (req.body || {}) as Partial<CandidateProfile>;
    // Never trust client-supplied authorization flags
    const { isOwner: _ignoreOwner, activeResume: _ignoreResume, ...patch } = rawPatch;

    const nowIso = new Date().toISOString();
    store.profile = {
      ...store.profile,
      ...patch,
      isOwner: Boolean(ctx?.isOwner),
      skills: Array.isArray(patch.skills)
        ? Array.from(new Set(patch.skills.map((s) => String(s).trim()).filter(Boolean)))
        : store.profile.skills,
      mustHaveSkills: Array.isArray(patch.mustHaveSkills)
        ? Array.from(new Set(patch.mustHaveSkills.map((s) => String(s).trim()).filter(Boolean)))
        : store.profile.mustHaveSkills,
      preferredRoleCategories: Array.isArray(patch.preferredRoleCategories)
        ? Array.from(
            new Set(patch.preferredRoleCategories.map((c) => String(c).trim()).filter(Boolean))
          )
        : store.profile.preferredRoleCategories || [],
      onboardingCompleted:
        typeof patch.onboardingCompleted === 'boolean'
          ? patch.onboardingCompleted
          : store.profile.onboardingCompleted,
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
          ? Math.min(50, Math.max(1, patch.maxAutoApplyPerBatch))
          : store.profile.maxAutoApplyPerBatch,
      followUpCadenceDays:
        typeof patch.followUpCadenceDays === 'number'
          ? Math.min(14, Math.max(1, patch.followUpCadenceDays))
          : store.profile.followUpCadenceDays || 2,
      cvTemplate: patch.cvTemplate
        ? {
            id: patch.cvTemplate.id || store.profile.cvTemplate?.id || `tpl_${Date.now()}`,
            filename:
              patch.cvTemplate.filename ||
              store.profile.cvTemplate?.filename ||
              'my_cv_template.txt',
            mimeType:
              patch.cvTemplate.mimeType || store.profile.cvTemplate?.mimeType || 'text/plain',
            uploadedAt:
              patch.cvTemplate.uploadedAt || store.profile.cvTemplate?.uploadedAt || nowIso,
            templateText:
              patch.cvTemplate.templateText ?? store.profile.cvTemplate?.templateText ?? '',
            coverLetterTemplateText:
              patch.cvTemplate.coverLetterTemplateText ??
              store.profile.cvTemplate?.coverLetterTemplateText ??
              '',
            coverLetterFilename:
              patch.cvTemplate.coverLetterFilename ??
              store.profile.cvTemplate?.coverLetterFilename,
            updatedAt: nowIso,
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
      const ctx = getActiveUserContext();
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'কোনো রিজিউমি ফাইল পাওয়া যায়নি।' });
        return;
      }

      const store = loadStore();
      const uploadsDir = getSafeUserUploadsDir(ctx);
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const diskName = `${Date.now()}_${safeName}`;
      const memKey = ctx && !ctx.isOwner ? `${ctx.userKey}:${diskName}` : diskName;

      if (ctx && !ctx.isOwner) {
        userMemoryResumes.set(memKey, {
          buffer: file.buffer,
          mimeType: file.mimetype || 'application/octet-stream',
        });
      } else {
        memoryResumes.set(diskName, {
          buffer: file.buffer,
          mimeType: file.mimetype || 'application/octet-stream',
        });
      }

      try {
        fs.mkdirSync(uploadsDir, { recursive: true });
        const targetPath = path.resolve(uploadsDir, diskName);
        if (targetPath.startsWith(path.resolve(uploadsDir) + path.sep)) {
          fs.writeFileSync(targetPath, file.buffer);
        }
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

      // Mirror uploaded CV text into user's cvTemplate if they don't have one yet (non-owners)
      if (!ctx?.isOwner && extractedText.length >= 20) {
        const nowIso = new Date().toISOString();
        store.profile.cvTemplate = {
          id: store.profile.cvTemplate?.id || `tpl_${Date.now()}`,
          filename: file.originalname,
          mimeType: file.mimetype || 'text/plain',
          uploadedAt: nowIso,
          updatedAt: nowIso,
          templateText: extractedText.slice(0, 12000),
          coverLetterTemplateText: store.profile.cvTemplate?.coverLetterTemplateText || '',
          coverLetterFilename: store.profile.cvTemplate?.coverLetterFilename,
        };
      }

      if (
        (req.body?.mergeSkills === 'true' || (!ctx?.isOwner && store.profile.skills.length === 0)) &&
        extractedSkills.length > 0
      ) {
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
      const ctx = getActiveUserContext();
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'কোনো CV বা কভার লেটার টেমপ্লেট ফাইল পাওয়া যায়নি।' });
        return;
      }

      const docType = req.body?.docType === 'cover' ? 'cover' : 'resume';
      const store = loadStore();
      const extractedText = extractResumeText(
        file.buffer,
        file.originalname,
        file.mimetype
      );

      if (!extractedText || extractedText.length < 20) {
        res.status(400).json({
          error:
            'আপলোড করা ফাইল থেকে পড়ার মতো টেক্সট পাওয়া যায়নি। অনুগ্রহ করে PDF, DOCX, TXT বা MD ফাইল ব্যবহার করুন।',
        });
        return;
      }

      // Save file safely in user's isolated upload directory
      try {
        const uploadsDir = getSafeUserUploadsDir(ctx);
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        const diskName = `${Date.now()}_${docType}_${safeName}`;
        fs.mkdirSync(uploadsDir, { recursive: true });
        const targetPath = path.resolve(uploadsDir, diskName);
        if (targetPath.startsWith(path.resolve(uploadsDir) + path.sep)) {
          fs.writeFileSync(targetPath, file.buffer);
        }
      } catch (err) {
        console.error('Template disk write skipped:', err);
      }

      const nowIso = new Date().toISOString();
      const prev = store.profile.cvTemplate;
      const defaultCover = ctx?.isOwner ? DEFAULT_COVER_LETTER_TEMPLATE_TEXT : '';

      const templateInfo: CvTemplateInfo =
        docType === 'cover'
          ? {
              id: prev?.id || `tpl_${Date.now()}`,
              filename: prev?.filename || store.profile.activeResume?.filename || 'my_cv_template.txt',
              mimeType: prev?.mimeType || 'text/plain',
              uploadedAt: prev?.uploadedAt || nowIso,
              updatedAt: nowIso,
              templateText:
                prev?.templateText || store.profile.activeResume?.extractedText || '',
              coverLetterTemplateText: extractedText.slice(0, 12000),
              coverLetterFilename: file.originalname,
            }
          : {
              id: `tpl_${Date.now()}`,
              filename: file.originalname,
              mimeType: file.mimetype || 'text/plain',
              uploadedAt: nowIso,
              updatedAt: nowIso,
              templateText: extractedText.slice(0, 12000),
              coverLetterTemplateText: prev?.coverLetterTemplateText || defaultCover,
              coverLetterFilename: prev?.coverLetterFilename,
            };

      store.profile.cvTemplate = templateInfo;
      saveStore(store);

      res.json({
        template: templateInfo,
        profile: store.profile,
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'ফাইল আপলোড করতে ব্যর্থ হয়েছে।',
      });
    }
  });

  app.get('/api/resumes/:filename', (req, res) => {
    const ctx = getActiveUserContext();
    const uploadsDir = getSafeUserUploadsDir(ctx);
    const safeFile = path.basename(String(req.params.filename || ''));
    if (!safeFile || !/^[A-Za-z0-9_.-]+$/.test(safeFile)) {
      res.status(400).send('অবৈধ ফাইলের নাম।');
      return;
    }
    const fullPath = path.resolve(uploadsDir, safeFile);
    if (fullPath.startsWith(path.resolve(uploadsDir) + path.sep) && fs.existsSync(fullPath)) {
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(fullPath);
      return;
    }
    const cached =
      ctx && !ctx.isOwner
        ? userMemoryResumes.get(`${ctx.userKey}:${safeFile}`)
        : memoryResumes.get(safeFile);
    if (cached) {
      res.setHeader('Cache-Control', 'private, no-store');
      res.type(cached.mimeType).send(cached.buffer);
      return;
    }
    res.status(404).send('রিজিউমি ফাইল পাওয়া যায়নি।');
  });

  app.post('/api/jobs/sync', async (req, res) => {
    try {
      const store = loadStore();
      const { addedCount, skippedSources, updatedSources } = await syncAllLiveJobs(store, {
        query: req.body?.query,
        location: req.body?.location,
        sources: req.body?.sources,
        includeSalesMarketing: req.body?.includeSalesMarketing,
      });

      res.json({
        jobs: buildEvaluatedJobs(store),
        syncMeta: store.syncMeta,
        profile: store.profile,
        addedCount,
        skippedSources,
        updatedSources,
      });
    } catch (err: any) {
      console.error('Job sync failed:', err);
      res.status(500).json({
        error: err?.message || 'চাকরি রিফ্রেশ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    }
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
      classifyRole(String(title), String(description || ''), true, true) || 'Tech';
    const cleanLoc = String(location || 'Dhaka, Bangladesh').trim();

    const newJob: JobListing = {
      id: `imported_${Date.now()}`,
      externalId: String(Date.now()),
      title: String(title).trim(),
      company: String(company).trim(),
      location: cleanLoc,
      region: inferJobRegion(cleanLoc, 'Imported URL'),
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
      applyUrl: sanitizeJobUrl(String(applyUrl).trim()) || String(applyUrl).trim(),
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

  app.post('/api/jobs/extract-and-add', upload.single('image'), async (req, res) => {
    try {
      const store = loadStore();
      const rawUrl = String((req.body?.url ?? '')).trim();
      const extraText = String((req.body?.text ?? '')).trim();
      const imageFile = req.file;

      if (!rawUrl && !imageFile && !extraText) {
        res.status(400).json({
          error: 'অনুগ্রহ করে একটি চাকরির লিংক দিন অথবা সার্কুলারের ছবি আপলোড করুন।',
        });
        return;
      }

      if (imageFile && !/^image\/(png|jpe?g|webp|gif)$/i.test(imageFile.mimetype)) {
        res.status(400).json({
          error: 'শুধুমাত্র JPG, PNG, WebP বা GIF ছবি আপলোড করা যাবে।',
        });
        return;
      }

      const cleanUrl = rawUrl
        ? sanitizeJobUrl(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`) || rawUrl
        : '';

      let bdDetails: Partial<JobListing> = {};
      let webPlainText = '';
      let webContacts: Partial<JobListing> = {};

      // 1) If a URL is given, try official Bdjobs API first or fetch HTML cleanly
      if (cleanUrl) {
        const bdIdMatch =
          cleanUrl.match(/bdjobs\.com\/h\/details\/(\d+)/i) ||
          cleanUrl.match(/[?&]jobid=(\d+)/i) ||
          cleanUrl.match(/bdjobs\.com\/.*?(\d{6,9})/i);

        if (bdIdMatch?.[1]) {
          bdDetails = await fetchBdjobsJobDetailsApi(bdIdMatch[1]);
        } else {
          const isLinkedIn = cleanUrl.includes('linkedin.com/jobs/view');
          const liId = isLinkedIn ? cleanUrl.match(/view\/(?:[^/]*-)?(\d+)/i)?.[1] : null;
          const fetchTarget = liId
            ? `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${liId}`
            : cleanUrl;

          const pageRes = await fetchWithTimeout(
            fetchTarget,
            {
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                Accept: 'text/html,application/xhtml+xml,application/json',
              },
            },
            6000
          );
          if (pageRes && pageRes.ok) {
            const html = await pageRes.text();
            const mailtos = Array.from(
              html.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)
            ).map((m) => m[1]);
            const tels = Array.from(
              html.matchAll(/tel:([+\d][\d\s-]{6,18})/gi)
            ).map((m) => m[1]);
            const titleTag =
              html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
              html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ||
              '';
            const cleanedBody = stripHtmlClean(
              html
                .replace(/<script[\s\S]*?<\/script>/gi, ' ')
                .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            );
            webPlainText = `${stripHtmlClean(titleTag)}\n${cleanedBody}`.slice(0, 7000);
            webContacts = extractContactDetails(
              `${mailtos.join(' ')} ${tels.join(' ')} ${webPlainText}`,
              ''
            );
          }
        }
      }

      // 2) Run fast Gemini 3.5 Flash Lite multimodal extraction if an image was uploaded
      //    OR if a non-Bdjobs URL returned raw text that needs structuring
      let aiExtracted: Record<string, any> = {};
      const apiKey = process.env.GEMINI_API_KEY;
      const needsAi = Boolean(
        apiKey &&
          (imageFile ||
            extraText ||
            (webPlainText && !bdDetails.title) ||
            (cleanUrl && !bdDetails.title && !webPlainText))
      );

      if (needsAi && apiKey) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              headers: { 'User-Agent': 'aistudio-build' },
            },
          });

          const textParts: string[] = [
            'Extract structured job circular details strictly from the provided image and/or text. NEVER fabricate emails, phone numbers, URLs, or salaries — leave fields empty string "" or 0 if not clearly visible/stated.',
          ];
          if (cleanUrl) textParts.push(`Source URL: ${cleanUrl}`);
          if (extraText) textParts.push(`User notes/text:\n${extraText.slice(0, 3000)}`);
          if (webPlainText) textParts.push(`Fetched webpage text:\n${webPlainText.slice(0, 5500)}`);

          const inputBlocks: Array<
            | { type: 'image'; mime_type: string; data: string }
            | { type: 'text'; text: string }
          > = [];

          if (imageFile) {
            inputBlocks.push({
              type: 'image',
              mime_type: imageFile.mimetype || 'image/jpeg',
              data: imageFile.buffer.toString('base64'),
            });
          }
          inputBlocks.push({
            type: 'text',
            text: textParts.join('\n\n'),
          });

          let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
          const aiCall = ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: inputBlocks,
            system_instruction:
              'You are a careful job circular extractor for Bangladesh job postings (supporting both English and Bengali circulars). Return ONLY accurate extracted JSON. Output empty string "" or 0 when a field is missing.',
            generation_config: {
              thinking_level: 'minimal',
            },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string', description: 'Exact job position title.' },
                  company: { type: 'string', description: 'Company or organization name.' },
                  location: { type: 'string', description: 'Job location (default Dhaka, Bangladesh if Bangladesh not specified).' },
                  workMode: { type: 'string', description: 'On-site, Hybrid, or Remote.' },
                  salaryMin: { type: 'number', description: 'Minimum monthly salary number if stated, else 0.' },
                  salaryMax: { type: 'number', description: 'Maximum monthly salary number if stated, else 0.' },
                  salaryCurrency: { type: 'string', description: 'BDT or USD (default BDT).' },
                  recruiterName: { type: 'string', description: 'HR / Recruiter / Contact person name if shown.' },
                  recruiterEmail: { type: 'string', description: 'Exact email address printed in circular if any.' },
                  recruiterPhone: { type: 'string', description: 'Exact phone / WhatsApp number printed in circular if any.' },
                  companyWebsite: { type: 'string', description: 'Company website URL if shown.' },
                  companyAddress: { type: 'string', description: 'Office address if shown.' },
                  companyBusiness: { type: 'string', description: 'Short 1-line summary of what the company does.' },
                  deadline: { type: 'string', description: 'Application deadline date if shown.' },
                  applyInstructions: { type: 'string', description: 'How to apply (email subject line, portal, walk-in, etc.).' },
                  applyUrl: { type: 'string', description: 'Application URL printed on the image if any.' },
                  requiredSkills: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Up to 8 concise skills mentioned.',
                  },
                  description: { type: 'string', description: 'Clean concise summary of responsibilities from the circular.' },
                  requirements: { type: 'string', description: 'Education, experience, and key requirements.' },
                },
                required: ['title', 'company', 'location', 'description'],
              },
            },
          });

          const timeoutPromise = new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => reject(new Error('Extraction timed out')), 15000);
          });

          const interaction = await Promise.race([aiCall, timeoutPromise]).finally(() => {
            if (timeoutHandle) clearTimeout(timeoutHandle);
          });

          if (interaction.output_text) {
            aiExtracted = JSON.parse(interaction.output_text);
          }
        } catch (aiErr) {
          console.error('Extract-and-add AI fallback:', aiErr);
        }
      }

      // 3) Combine extracted fields (official Bdjobs API > AI extraction > raw HTML regex)
      const pickStr = (...vals: Array<any>) => {
        for (const v of vals) {
          if (typeof v === 'string' && v.trim()) return v.trim();
        }
        return '';
      };

      const finalTitle = pickStr(bdDetails.title, aiExtracted.title, 'Job Opportunity');
      const finalCompany = pickStr(
        bdDetails.company,
        aiExtracted.company,
        cleanUrl
          ? (() => {
              try {
                return new URL(cleanUrl).hostname.replace(/^www\./, '');
              } catch {
                return 'Company';
              }
            })()
          : 'Company'
      );
      const finalLocation = pickStr(bdDetails.location, aiExtracted.location, 'Dhaka, Bangladesh');
      const finalApplyUrl =
        pickStr(
          cleanUrl,
          aiExtracted.applyUrl,
          bdDetails.companyWebsite,
          aiExtracted.companyWebsite
        ) || 'https://bdjobs.com';

      const finalDesc = pickStr(
        bdDetails.description,
        aiExtracted.description,
        extraText,
        webPlainText.slice(0, 1200),
        `Imported from ${imageFile ? 'uploaded job circular image' : cleanUrl}`
      );
      const finalReqs = pickStr(bdDetails.requirements, aiExtracted.requirements);
      const finalApplyInst = pickStr(bdDetails.applyInstructions, aiExtracted.applyInstructions);
      const finalDeadline = pickStr(bdDetails.deadline, aiExtracted.deadline);
      const finalAddress = pickStr(bdDetails.companyAddress, aiExtracted.companyAddress);
      const finalWebsite = pickStr(bdDetails.companyWebsite, aiExtracted.companyWebsite);
      const finalBusiness = pickStr(bdDetails.companyBusiness, aiExtracted.companyBusiness);
      const finalRecruiterName = pickStr(bdDetails.recruiterName, aiExtracted.recruiterName);

      // Deterministic email/phone extractor across combined text so nothing visible is missed
      const combinedContacts = extractContactDetails(
        `${bdDetails.recruiterEmail || ''} ${aiExtracted.recruiterEmail || ''} ${webContacts.recruiterEmail || ''} ${bdDetails.recruiterPhone || ''} ${aiExtracted.recruiterPhone || ''} ${webContacts.recruiterPhone || ''} ${finalApplyInst} ${finalDesc}`,
        finalCompany
      );

      const finalEmail = pickStr(
        bdDetails.recruiterEmail,
        aiExtracted.recruiterEmail,
        webContacts.recruiterEmail,
        combinedContacts.recruiterEmail
      );
      const finalPhone = pickStr(
        bdDetails.recruiterPhone,
        aiExtracted.recruiterPhone,
        webContacts.recruiterPhone,
        combinedContacts.recruiterPhone
      );

      const aiSkills = Array.isArray(aiExtracted.requiredSkills)
        ? aiExtracted.requiredSkills.map((s: any) => String(s).trim()).filter(Boolean)
        : [];
      const parsedSkills = extractSkillsFromText(`${finalTitle} ${finalDesc} ${finalReqs}`);
      const requiredSkills = Array.from(
        new Set([...(bdDetails.requiredSkills || []), ...aiSkills, ...parsedSkills])
      ).slice(0, 10);

      const roleCategory =
        classifyRole(finalTitle, `${finalDesc} ${finalBusiness}`, true, true) || 'Sales & Marketing';

      const wm = String(aiExtracted.workMode || '').toLowerCase();
      const finalWorkMode: Exclude<WorkMode, 'Any'> = wm.includes('remote')
        ? 'Remote'
        : wm.includes('hybrid')
          ? 'Hybrid'
          : 'On-site';

      const rawMin = bdDetails.salaryMin || Number(aiExtracted.salaryMin || 0) || null;
      const rawMax = bdDetails.salaryMax || Number(aiExtracted.salaryMax || 0) || null;
      const currency =
        pickStr(aiExtracted.salaryCurrency, 'BDT').toUpperCase() === 'USD' ? 'USD' : 'BDT';

      const isBdjobsUrl = /bdjobs\.com/i.test(finalApplyUrl);
      const nowIso = new Date().toISOString();

      // Deduplicate if same exact URL already exists
      const existing = cleanUrl
        ? store.jobs.find((j) => j.applyUrl.toLowerCase() === finalApplyUrl.toLowerCase())
        : undefined;

      let savedJob: JobListing;
      if (existing) {
        if (finalTitle && finalTitle !== 'Job Opportunity') existing.title = finalTitle;
        if (finalCompany && finalCompany !== 'Company') existing.company = finalCompany;
        if (finalLocation) existing.location = finalLocation;
        if (finalDesc.length >= (existing.description || '').length) existing.description = finalDesc;
        if (finalReqs) existing.requirements = finalReqs;
        if (finalApplyInst) existing.applyInstructions = finalApplyInst;
        if (finalDeadline) existing.deadline = finalDeadline;
        if (finalAddress) existing.companyAddress = finalAddress;
        if (finalWebsite) existing.companyWebsite = finalWebsite;
        if (finalBusiness) existing.companyBusiness = finalBusiness;
        if (finalRecruiterName && !existing.recruiterName) existing.recruiterName = finalRecruiterName;
        if (finalEmail && !existing.recruiterEmail) existing.recruiterEmail = finalEmail;
        if (finalPhone && !existing.recruiterPhone) existing.recruiterPhone = finalPhone;
        if (rawMin && !existing.salaryMin) existing.salaryMin = rawMin;
        if (rawMax && !existing.salaryMax) existing.salaryMax = rawMax;
        if (requiredSkills.length > 0) {
          existing.requiredSkills = Array.from(
            new Set([...existing.requiredSkills, ...requiredSkills])
          ).slice(0, 10);
        }
        existing.syncedAt = nowIso;
        savedJob = existing;
      } else {
        savedJob = {
          id: `extracted_${Date.now()}`,
          externalId: String(Date.now()),
          title: finalTitle,
          company: finalCompany,
          location: finalLocation,
          region: inferJobRegion(finalLocation, isBdjobsUrl ? 'Bdjobs Live' : 'Imported URL'),
          workMode: finalWorkMode,
          roleCategory,
          salaryMin: rawMin,
          salaryMax: rawMax,
          salaryCurrency: currency,
          requiredSkills: requiredSkills.length > 0 ? requiredSkills : [],
          description: finalDesc,
          requirements: finalReqs || undefined,
          applyInstructions: finalApplyInst || undefined,
          deadline: finalDeadline || undefined,
          companyAddress: finalAddress || undefined,
          companyWebsite: finalWebsite || undefined,
          companyBusiness: finalBusiness || undefined,
          recruiterName: finalRecruiterName || undefined,
          recruiterEmail: finalEmail || undefined,
          recruiterPhone: finalPhone || undefined,
          companyLinkedinUrl: combinedContacts.companyLinkedinUrl,
          recruiterLinkedinUrl: combinedContacts.recruiterLinkedinUrl,
          applyUrl: finalApplyUrl,
          source: isBdjobsUrl ? 'Bdjobs Live' : 'Imported URL',
          easyApply: Boolean(finalEmail),
          postedAt: nowIso,
          syncedAt: nowIso,
        };
        store.jobs = [savedJob, ...store.jobs];
      }

      store.syncMeta.totalJobs = store.jobs.length;
      saveStore(store);

      const evaluatedJobs = buildEvaluatedJobs(store);
      const evaluatedTarget = evaluatedJobs.find((j) => j.id === savedJob.id) || null;
      const foundBits: string[] = [];
      if (savedJob.title) foundBits.push('পদের নাম');
      if (savedJob.company) foundBits.push('কোম্পানি');
      if (savedJob.recruiterEmail) foundBits.push('ইমেইল');
      if (savedJob.recruiterPhone) foundBits.push('ফোন নম্বর');
      if (savedJob.deadline) foundBits.push('শেষ তারিখ');

      res.json({
        job: evaluatedTarget,
        jobs: evaluatedJobs,
        syncMeta: store.syncMeta,
        extractedFields: foundBits,
        usedImage: Boolean(imageFile),
      });
    } catch (err: any) {
      console.error('extract-and-add error:', err);
      res.status(500).json({
        error: err?.message || 'ছবি বা লিংক থেকে তথ্য বের করা যায়নি।',
      });
    }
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
        if (enriched.companyWebsite && !targetApp.companyWebsite) {
          targetApp.companyWebsite = enriched.companyWebsite;
        }
        if (enriched.companyAddress && !targetApp.companyAddress) {
          targetApp.companyAddress = enriched.companyAddress;
        }
        if (enriched.companyLinkedinUrl) {
          targetApp.companyLinkedinUrl = enriched.companyLinkedinUrl;
        }
        if (enriched.recruiterLinkedinUrl) {
          targetApp.recruiterLinkedinUrl = enriched.recruiterLinkedinUrl;
        }
        if (enriched.description && (!targetApp.companySummary || targetApp.companySummary.length < 40)) {
          targetApp.companySummary = enriched.description.slice(0, 260);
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

  app.get('/api/jobs/:jobId/details', async (req, res) => {
    try {
      const store = loadStore();
      const job = store.jobs.find((j) => j.id === req.params.jobId);
      if (!job) {
        res.status(404).json({ error: 'Job not found.' });
        return;
      }
      const extra = await enrichJobFromUrl(job);
      if (extra.description && extra.description.length >= (job.description || '').length) {
        job.description = extra.description;
      }
      if (extra.requirements) job.requirements = extra.requirements;
      if (extra.applyInstructions) job.applyInstructions = extra.applyInstructions;
      if (extra.deadline) job.deadline = extra.deadline;
      if (extra.companyBusiness) job.companyBusiness = extra.companyBusiness;
      if (extra.companyWebsite) job.companyWebsite = extra.companyWebsite;
      if (extra.companyAddress) job.companyAddress = extra.companyAddress;
      if (extra.recruiterName && !job.recruiterName) job.recruiterName = extra.recruiterName;
      if (extra.recruiterEmail && !job.recruiterEmail) job.recruiterEmail = extra.recruiterEmail;
      if (extra.recruiterPhone && !job.recruiterPhone) job.recruiterPhone = extra.recruiterPhone;
      if (extra.companyLinkedinUrl) job.companyLinkedinUrl = extra.companyLinkedinUrl;
      if (extra.recruiterLinkedinUrl) job.recruiterLinkedinUrl = extra.recruiterLinkedinUrl;
      if (extra.salaryMin && !job.salaryMin) job.salaryMin = extra.salaryMin;
      if (extra.salaryMax && !job.salaryMax) job.salaryMax = extra.salaryMax;
      if (extra.requiredSkills?.length) {
        job.requiredSkills = Array.from(new Set([...job.requiredSkills, ...extra.requiredSkills])).slice(0, 10);
      }
      saveStore(store);

      const evaluated = buildEvaluatedJobs(store).find((j) => j.id === job.id) || null;
      res.json({ job: evaluated, jobs: buildEvaluatedJobs(store) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Could not load job details.' });
    }
  });

  app.post('/api/applications/personalize', async (req, res) => {
    try {
      const store = loadStore();
      const { applicationId, jobId, skipEnrich } = req.body as {
        applicationId?: string;
        jobId?: string;
        skipEnrich?: boolean;
      };

      const appRecord = applicationId
        ? store.applications.find((a) => a.id === applicationId)
        : store.applications.find((a) => a.jobId === jobId);

      const job = store.jobs.find((j) => j.id === (jobId || appRecord?.jobId));

      if (!appRecord && !job) {
        res.status(404).json({ error: 'Job or application not found.' });
        return;
      }

      // Skip redundant network enrichment if already fetched by /details or already rich on disk
      const alreadyEnriched = Boolean(
        job &&
          job.description &&
          job.description.length >= 180 &&
          (job.requirements || job.companyAddress || job.applyInstructions)
      );
      let liveDetails: Partial<JobListing> = {};
      if (job && !skipEnrich && !alreadyEnriched) {
        liveDetails = await enrichJobFromUrl(job);
        Object.assign(job, liveDetails);
      }

      const syntheticJob: JobListing = job || {
        id: appRecord!.jobId,
        externalId: appRecord!.jobId,
        title: appRecord!.jobTitle,
        company: appRecord!.company,
        location: appRecord!.location,
        workMode: appRecord!.workMode,
        roleCategory: appRecord!.roleCategory,
        salaryMin: appRecord!.salaryMin,
        salaryMax: appRecord!.salaryMax,
        salaryCurrency: appRecord!.salaryCurrency || 'BDT',
        requiredSkills: appRecord!.matchedSkills,
        description: appRecord!.companySummary || '',
        applyUrl: appRecord!.applyUrl,
        source: (appRecord!.source as JobSource) || 'Imported URL',
        easyApply: false,
        postedAt: appRecord!.appliedAt,
        syncedAt: new Date().toISOString(),
        recruiterName: appRecord!.recruiterName,
        recruiterEmail: appRecord!.recruiterEmail,
        recruiterPhone: appRecord!.recruiterPhone,
        companyWebsite: appRecord!.companyWebsite,
        companyAddress: appRecord!.companyAddress,
      };

      const ctx = getActiveUserContext();
      const evalResult = evaluateJob(syntheticJob, store.profile);
      let kit: PreparedApplicationKit = buildTemplateApplicationKit(
        syntheticJob,
        store.profile,
        evalResult.matchedSkills,
        Boolean(ctx?.isOwner)
      );

      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const cvTemplate = ctx?.isOwner
            ? store.profile.cvTemplate?.templateText || DEFAULT_CV_TEMPLATE_TEXT
            : store.profile.cvTemplate?.templateText || store.profile.activeResume?.extractedText || '';
          const coverTemplate = ctx?.isOwner
            ? store.profile.cvTemplate?.coverLetterTemplateText || DEFAULT_COVER_LETTER_TEMPLATE_TEXT
            : store.profile.cvTemplate?.coverLetterTemplateText || '';
          const resumeTruth = ctx?.isOwner
            ? store.profile.activeResume?.extractedText || DEFAULT_CV_TEMPLATE_TEXT
            : store.profile.activeResume?.extractedText || store.profile.cvTemplate?.templateText || '';

          const contactLine = [
            store.profile.fullName || 'Candidate',
            store.profile.phone,
            store.profile.notificationEmail,
            store.profile.portfolioUrl,
            store.profile.linkedinUrl,
          ]
            .filter(Boolean)
            .join(' | ');

          const prompt = ctx?.isOwner
            ? `Update directly OVER the candidate's two MASTER BASE FILES below (Master Resume & Master Cover Letter) to tailor them specifically for the target POSITION and day-to-day TASKS.

CRITICAL RULES:
1. DO NOT invent a new generic format. Preserve the EXACT section structure and voice of BOTH master files:
   - For personalizedCvText: keep the exact headings "HOW I WORK", "TOOLKIT", "PROBLEMS I'VE SOLVED", "EXPERIENCE", "EDUCATION". Adapt the tagline under the name, reorder/sharpen the bullets inside HOW I WORK, TOOLKIT, PROBLEMS I'VE SOLVED, and EXPERIENCE so they directly address the target position and tasks at ${syntheticJob.company}.
   - For personalizedCoverLetter: keep the exact header block (SHAH ISTIAK SHANTO / Dhaka, Bangladesh / Phone / Email / Portfolio), the line "Subject: Application for the ${syntheticJob.title} Position at ${syntheticJob.company}", greeting ("${syntheticJob.recruiterName ? `Dear ${syntheticJob.recruiterName},` : 'Dear Hiring Manager,'}"), the exact 5-paragraph flow, and closing ("Sincerely,\\nShah Istiak Shanto"). Rewrite each paragraph smoothly over the master text to highlight how Shanto's real experience maps to the target role's actual tasks.
2. Only use verified facts from the master files & projects (Prothom Alo, bdnews24.com, Walton Digi-Tech Industries Ltd. / Jonoshumari 2022 400,000+ tablets, B.Sc. CSE BUBT 2015–2019 CGPA 2.95/4.00, HSC Bangladesh Navy College 2012–2014 GPA 4.80/5.00, Factory ERP - Indigo Denim, Editorial platform - Doinik Obhimot [https://doinikobhimot.vercel.app/], Explore Electronics). Never invent employers, dates, degrees, or fake projects.
3. Exact contact info: ${contactLine}.
4. Do NOT add visa sponsorship, DOB, or German language claims unless the target job explicitly asks for international relocation.

TARGET POSITION & TASKS:
- Role: ${syntheticJob.title}
- Category: ${syntheticJob.roleCategory || 'Tech'}
- Company: ${syntheticJob.company}
- Business: ${syntheticJob.companyBusiness || 'N/A'}
- Location: ${syntheticJob.location}
- Skills: ${syntheticJob.requiredSkills.join(', ')}
- Job Tasks / Description: ${(syntheticJob.description || '').slice(0, 2000)}
- Requirements: ${(syntheticJob.requirements || '').slice(0, 900)}
- Apply Instructions: ${(syntheticJob.applyInstructions || '').slice(0, 400)}
- Recruiter: ${syntheticJob.recruiterName || 'Hiring Manager'} (${syntheticJob.recruiterEmail || 'No email'})

MASTER RESUME FILE (update directly over this structure & voice):
${cvTemplate.slice(0, 3200)}

MASTER COVER LETTER FILE (update directly over this structure & flow):
${coverTemplate.slice(0, 2400)}

ADDITIONAL VERIFIED CONTEXT:
${resumeTruth.slice(0, 1200)}`
            : `Tailor the candidate's CV, cover letter, and recruiter outreach strictly using ONLY the candidate's own uploaded CV, cover letter, and profile info below.

CRITICAL RULES:
1. Never invent employers, degrees, dates, projects, or contact details that are not present in the candidate's data below.
2. Preserve the candidate's voice and real experience while sharpening alignment to the target position and tasks at ${syntheticJob.company}.
3. Exact contact info to include in signature (omit any missing field): ${contactLine}.
4. Greeting: "${syntheticJob.recruiterName ? `Dear ${syntheticJob.recruiterName},` : 'Dear Hiring Manager,'}".

TARGET POSITION & TASKS:
- Role: ${syntheticJob.title}
- Category: ${syntheticJob.roleCategory || 'General'}
- Company: ${syntheticJob.company}
- Location: ${syntheticJob.location}
- Required Skills: ${syntheticJob.requiredSkills.join(', ')}
- Job Description: ${(syntheticJob.description || '').slice(0, 2000)}
- Requirements: ${(syntheticJob.requirements || '').slice(0, 900)}

CANDIDATE SKILLS:
${(store.profile.skills || []).join(', ') || 'Not specified'}

CANDIDATE CV BASE TEXT:
${cvTemplate.slice(0, 3600) || 'Not uploaded yet'}

CANDIDATE COVER LETTER BASE TEXT:
${coverTemplate.slice(0, 2400) || 'Not uploaded yet'}

ADDITIONAL RESUME TEXT:
${resumeTruth.slice(0, 1200)}`;

          let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
          const aiCall = ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: prompt,
            system_instruction:
              'You tailor resumes and cover letters strictly by updating over the candidate’s exact two master files to match the target position and tasks. Output valid JSON immediately.',
            generation_config: {
              thinking_level: 'minimal',
            },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  personalizedCvText: {
                    type: 'string',
                    description: 'Complete tailored plain-text CV ready to export as PDF.',
                  },
                  personalizedCoverLetter: {
                    type: 'string',
                    description: 'Complete tailored English cover letter for this exact company and role.',
                  },
                  coldEmailSubject: {
                    type: 'string',
                    description: 'Short compelling email subject line.',
                  },
                  personalizedColdEmail: {
                    type: 'string',
                    description: 'Concise 90-120 word email body to send directly to HR/recruiter. MUST end with the full email signature including name, phone, email, portfolio URL, and LinkedIn URL.',
                  },
                  portalPitch: {
                    type: 'string',
                    description: 'Short 3-4 sentence answer for "Why should we hire you?" / portal message box.',
                  },
                  chatOrCallScript: {
                    type: 'string',
                    description: 'Short 3-sentence WhatsApp / LinkedIn DM / Phone call opener script tailored to this role.',
                  },
                  followUpScript: {
                    type: 'string',
                    description: 'Polite short follow-up message to send 2 days after applying.',
                  },
                  actionTip: {
                    type: 'string',
                    description: '1 crisp practical sentence WRITTEN IN BANGLA (বাংলা) telling the candidate what to do first for this specific posting (remember their portfolio CV is main priority unless they switch to the tailored CV).',
                  },
                },
                required: [
                  'personalizedCvText',
                  'personalizedCoverLetter',
                  'coldEmailSubject',
                  'personalizedColdEmail',
                  'portalPitch',
                  'chatOrCallScript',
                  'followUpScript',
                  'actionTip',
                ],
              },
            },
          });

          const timeoutPromise = new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(
              () => reject(new Error('AI tailoring timed out after 12s — using fast template')),
              12000
            );
          });

          const interaction = await Promise.race([aiCall, timeoutPromise]).finally(() => {
            if (timeoutHandle) clearTimeout(timeoutHandle);
          });

          const outputText = interaction.output_text;
          if (outputText) {
            const parsed = JSON.parse(outputText);
            kit = {
              ...kit,
              ...parsed,
              generatedAt: new Date().toISOString(),
              generatedBy: 'gemini',
            };
          }
        } catch (aiErr) {
          console.error('Gemini personalize fallback to template:', aiErr);
        }
      }

      // Preserve user's CV source choice; default is always Portfolio CV (main priority)
      const preservedCvSource: CvSource =
        job?.preparedKit?.selectedCvSource ||
        appRecord?.preparedKit?.selectedCvSource ||
        appRecord?.selectedCvSource ||
        'portfolio';
      kit.selectedCvSource = preservedCvSource;

      const resolvedResumeFilename =
        preservedCvSource === 'generated'
          ? kit.recommendedCvFilename
          : store.profile.activeResume?.filename || kit.recommendedCvFilename;

      const nowIso = new Date().toISOString();
      if (job) {
        job.preparedKit = kit;
      }

      if (appRecord) {
        appRecord.preparedKit = kit;
        appRecord.selectedCvSource = preservedCvSource;
        appRecord.personalizedCvText = kit.personalizedCvText;
        appRecord.personalizedCoverLetter = kit.personalizedCoverLetter;
        appRecord.personalizedColdEmail = kit.personalizedColdEmail;
        appRecord.tailoredCoverNote = kit.personalizedCoverLetter;
        appRecord.resumeFilename = resolvedResumeFilename;
        appRecord.personalizedAt = nowIso;
        appRecord.updatedAt = nowIso;
        if (liveDetails.recruiterEmail && !appRecord.recruiterEmail) {
          appRecord.recruiterEmail = liveDetails.recruiterEmail;
        }
        if (liveDetails.recruiterPhone && !appRecord.recruiterPhone) {
          appRecord.recruiterPhone = liveDetails.recruiterPhone;
        }
        if (liveDetails.companyWebsite && !appRecord.companyWebsite) {
          appRecord.companyWebsite = liveDetails.companyWebsite;
        }
        if (liveDetails.companyAddress && !appRecord.companyAddress) {
          appRecord.companyAddress = liveDetails.companyAddress;
        }
        if (liveDetails.companyLinkedinUrl && !appRecord.companyLinkedinUrl) {
          appRecord.companyLinkedinUrl = liveDetails.companyLinkedinUrl;
        }
        if (liveDetails.description && (!appRecord.companySummary || appRecord.companySummary.length < 40)) {
          appRecord.companySummary = liveDetails.description.slice(0, 260);
        }
        appRecord.timeline.unshift({
          id: `evt_${Date.now()}`,
          timestamp: nowIso,
          type: 'NOTE',
          title: 'তৈরিকৃত সিভি ও কভার লেটার হালনাগাদ হয়েছে',
          detail: `নির্বাচিত সিভি: ${resolvedResumeFilename}`,
        });
      }

      saveStore(store);
      const evaluatedJobs = buildEvaluatedJobs(store);
      res.json({
        kit,
        personalizedCvText: kit.personalizedCvText,
        personalizedCoverLetter: kit.personalizedCoverLetter,
        personalizedColdEmail: kit.personalizedColdEmail,
        job: job ? evaluatedJobs.find((j) => j.id === job.id) || null : null,
        application: appRecord || null,
        applications: store.applications,
        jobs: evaluatedJobs,
      });
    } catch (err: any) {
      console.error('Personalize error:', err);
      res.status(500).json({
        error: err?.message || 'সিভি এবং কভার লেটার তৈরি করা যায়নি।',
      });
    }
  });

  app.patch('/api/applications/kit', (req, res) => {
    try {
      const ctx = getActiveUserContext();
      const store = loadStore();
      const {
        jobId,
        applicationId,
        selectedCvSource,
        personalizedCvText,
        personalizedCoverLetter,
        coldEmailSubject,
        personalizedColdEmail,
      } = req.body as {
        jobId?: string;
        applicationId?: string;
        selectedCvSource?: CvSource;
        personalizedCvText?: string;
        personalizedCoverLetter?: string;
        coldEmailSubject?: string;
        personalizedColdEmail?: string;
      };

      const appRecord = applicationId
        ? store.applications.find((a) => a.id === applicationId)
        : jobId
          ? store.applications.find((a) => a.jobId === jobId)
          : undefined;
      const job = store.jobs.find((j) => j.id === (jobId || appRecord?.jobId));

      if (!job && !appRecord) {
        res.status(404).json({ error: 'চাকরি বা আবেদন খুঁজে পাওয়া যায়নি।' });
        return;
      }

      const nowIso = new Date().toISOString();
      const baseKit =
        job?.preparedKit ||
        appRecord?.preparedKit ||
        buildTemplateApplicationKit(
          job || {
            id: appRecord!.jobId,
            externalId: appRecord!.jobId,
            title: appRecord!.jobTitle,
            company: appRecord!.company,
            location: appRecord!.location,
            workMode: appRecord!.workMode,
            roleCategory: appRecord!.roleCategory,
            salaryMin: appRecord!.salaryMin,
            salaryMax: appRecord!.salaryMax,
            salaryCurrency: appRecord!.salaryCurrency || 'BDT',
            requiredSkills: appRecord!.matchedSkills,
            description: appRecord!.companySummary || '',
            applyUrl: appRecord!.applyUrl,
            source: (appRecord!.source as JobSource) || 'Imported URL',
            easyApply: false,
            postedAt: appRecord!.appliedAt,
            syncedAt: nowIso,
          },
          store.profile,
          appRecord?.matchedSkills || [],
          Boolean(ctx?.isOwner)
        );

      const nextSource: CvSource =
        selectedCvSource === 'generated' || selectedCvSource === 'portfolio'
          ? selectedCvSource
          : baseKit.selectedCvSource || 'portfolio';

      const textEdited =
        typeof personalizedCvText === 'string' ||
        typeof personalizedCoverLetter === 'string' ||
        typeof coldEmailSubject === 'string' ||
        typeof personalizedColdEmail === 'string';

      const updatedKit: PreparedApplicationKit = {
        ...baseKit,
        selectedCvSource: nextSource,
        ...(typeof personalizedCvText === 'string' ? { personalizedCvText } : {}),
        ...(typeof personalizedCoverLetter === 'string' ? { personalizedCoverLetter } : {}),
        ...(typeof coldEmailSubject === 'string' ? { coldEmailSubject } : {}),
        ...(typeof personalizedColdEmail === 'string' ? { personalizedColdEmail } : {}),
        ...(textEdited ? { editedAt: nowIso } : {}),
      };

      const resolvedResumeFilename =
        nextSource === 'generated'
          ? updatedKit.recommendedCvFilename
          : store.profile.activeResume?.filename || updatedKit.recommendedCvFilename;

      if (job) {
        job.preparedKit = updatedKit;
      }

      if (appRecord) {
        appRecord.preparedKit = updatedKit;
        appRecord.selectedCvSource = nextSource;
        appRecord.resumeFilename = resolvedResumeFilename;
        if (typeof personalizedCvText === 'string') {
          appRecord.personalizedCvText = personalizedCvText;
        }
        if (typeof personalizedCoverLetter === 'string') {
          appRecord.personalizedCoverLetter = personalizedCoverLetter;
          appRecord.tailoredCoverNote = personalizedCoverLetter;
        }
        if (typeof personalizedColdEmail === 'string') {
          appRecord.personalizedColdEmail = personalizedColdEmail;
        }
        appRecord.updatedAt = nowIso;
      }

      saveStore(store);
      const evaluatedJobs = buildEvaluatedJobs(store);
      res.json({
        kit: updatedKit,
        job: job ? evaluatedJobs.find((j) => j.id === job.id) || null : null,
        application: appRecord || null,
        applications: store.applications,
        jobs: evaluatedJobs,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'পরিবর্তন সেভ করা যায়নি।' });
    }
  });

  app.post('/api/applications/apply', async (req, res) => {
    const store = loadStore();
    const { jobId, method, status } = req.body as {
      jobId: string;
      method?: 'Auto-Applied' | 'Manual';
      status?: 'Saved' | 'Applied';
    };

    const hasCvReady = Boolean(
      store.profile.activeResume ||
        store.jobs.find((j) => j.id === jobId)?.preparedKit?.personalizedCvText
    );
    if (!hasCvReady) {
      res.status(400).json({ error: 'আবেদন জমা দেওয়ার আগে অনুগ্রহ করে আপনার সিভি আপলোড করুন।' });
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

    // Always fetch latest company info & recruiter contacts when marking Applied
    const extra = await enrichJobFromUrl(job);
    if (extra.description) job.description = extra.description;
    if (extra.companyWebsite) job.companyWebsite = extra.companyWebsite;
    if (extra.companyAddress) job.companyAddress = extra.companyAddress;
    if (extra.recruiterName && !job.recruiterName) job.recruiterName = extra.recruiterName;
    if (extra.recruiterEmail && !job.recruiterEmail) job.recruiterEmail = extra.recruiterEmail;
    if (extra.recruiterPhone && !job.recruiterPhone) job.recruiterPhone = extra.recruiterPhone;
    if (extra.companyLinkedinUrl) job.companyLinkedinUrl = extra.companyLinkedinUrl;
    if (extra.recruiterLinkedinUrl) job.recruiterLinkedinUrl = extra.recruiterLinkedinUrl;

    const evalResult = evaluateJob(job, store.profile);
    const now = new Date();
    const nowIso = now.toISOString();
    const cadenceDays = store.profile.followUpCadenceDays || 2;
    const submissionMethod = method || 'Manual';
    const initialStatus: ApplicationStatus = status === 'Saved' ? 'Saved' : 'Applied';
    const methodLabel =
      initialStatus === 'Saved'
        ? 'CRM লিড হিসেবে সংরক্ষিত'
        : submissionMethod === 'Auto-Applied'
          ? 'স্বয়ংক্রিয়ভাবে প্রস্তুত'
          : 'ট্র্যাকারে যোগকৃত';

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
      status: initialStatus,
      appliedAt: nowIso,
      updatedAt: nowIso,
      submissionMethod,
      resumeFilename:
        job.preparedKit?.selectedCvSource === 'generated'
          ? job.preparedKit.recommendedCvFilename
          : store.profile.activeResume?.filename || job.preparedKit?.recommendedCvFilename || 'CV.pdf',
      selectedCvSource:
        store.profile.activeResume
          ? job.preparedKit?.selectedCvSource || 'portfolio'
          : 'generated',
      matchedSkills: evalResult.matchedSkills,
      skillMatchPct: evalResult.skillMatchPct,
      tailoredCoverNote:
        job.preparedKit?.personalizedCoverLetter ||
        renderCoverNote(
          store.profile.coverNoteTemplate,
          job,
          evalResult.matchedSkills,
          store.profile
        ),
      personalizedCvText: job.preparedKit?.personalizedCvText,
      personalizedCoverLetter: job.preparedKit?.personalizedCoverLetter,
      personalizedColdEmail: job.preparedKit?.personalizedColdEmail,
      personalizedAt: job.preparedKit?.generatedAt,
      preparedKit: job.preparedKit,
      nextFollowUpAt:
        initialStatus === 'Saved'
          ? addBusinessDaysIso(now, 1)
          : addBusinessDaysIso(now, cadenceDays),
      followUpCompleted: false,
      followUpCadenceDays: cadenceDays,
      followUpCount: 0,
      priority: derivePriority(evalResult.skillMatchPct),
      nextAction: suggestNextAction(
        initialStatus,
        0,
        Boolean(job.recruiterEmail),
        Boolean(job.recruiterPhone)
      ),
      followUpLogs: [],
      recruiterName: job.recruiterName || '',
      recruiterEmail: job.recruiterEmail || '',
      recruiterPhone: job.recruiterPhone || '',
      companyWebsite: job.companyWebsite || '',
      companyAddress: job.companyAddress || '',
      companySummary: (job.description || '').slice(0, 260),
      companyLinkedinUrl: job.companyLinkedinUrl,
      recruiterLinkedinUrl: job.recruiterLinkedinUrl,
      notes:
        initialStatus === 'Saved'
          ? `Saved to follow-up list. Portal: ${job.applyUrl}`
          : `Applied with ${job.preparedKit?.recommendedCvFilename || store.profile.activeResume?.filename || 'CV.pdf'}. Follow up in ${cadenceDays} business days.`,
      timeline: [
        {
          id: `evt_${Date.now()}`,
          timestamp: nowIso,
          type: 'APPLIED',
          title: `Moved to Follow-Up (${methodLabel})`,
          detail: `${job.preparedKit?.recommendedCvFilename || store.profile.activeResume?.filename || 'CV.pdf'} (${evalResult.skillMatchPct}% match)`,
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

    const batchLimit = store.profile.maxAutoApplyPerBatch || 25;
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
        priority: derivePriority(evalRes.skillMatchPct),
        nextAction: suggestNextAction(
          'Applied',
          0,
          Boolean(job.recruiterEmail),
          Boolean(job.recruiterPhone)
        ),
        followUpLogs: [],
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
            title: 'যোগ্য পদ CRM ট্র্যাকারে যুক্ত হয়েছে',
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
            : 'কেন্দ্রীয় CRM পাইপলাইন থেকে হালনাগাদ করা হয়েছে।',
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

    const nextStatus = patch.status || current.status;
    const updated: ApplicationRecord = {
      ...current,
      ...patch,
      updatedAt: nowIso,
      nextAction:
        patch.nextAction !== undefined
          ? patch.nextAction
          : patch.status && patch.status !== current.status
            ? suggestNextAction(
                nextStatus,
                current.followUpCount || 0,
                Boolean(patch.recruiterEmail ?? current.recruiterEmail),
                Boolean(patch.recruiterPhone ?? current.recruiterPhone)
              )
            : current.nextAction,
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

    const { note, nextFollowUpDays, channel, nextAction } = req.body as {
      note?: string;
      nextFollowUpDays?: number;
      channel?: FollowUpChannel;
      nextAction?: string;
    };
    const current = store.applications[idx];
    const now = new Date();
    const nowIso = now.toISOString();
    const touchChannel: FollowUpChannel = channel || 'Email';
    const nextCount = (current.followUpCount || 0) + 1;

    const nextDate =
      typeof nextFollowUpDays === 'number' && nextFollowUpDays > 0
        ? addBusinessDaysIso(now, nextFollowUpDays)
        : nextFollowUpDays === 0
          ? null
          : addBusinessDaysIso(now, current.followUpCadenceDays || 2);

    const logItem = {
      id: `flog_${Date.now()}`,
      timestamp: nowIso,
      channel: touchChannel,
      note: note?.trim() || `${touchChannel} মাধ্যমে ফলো-আপ #${nextCount} সম্পন্ন।`,
    };

    const nextStatus: ApplicationStatus =
      current.status === 'Saved' && touchChannel === 'Portal' ? 'Applied' : current.status;

    const updated: ApplicationRecord = {
      ...current,
      status: nextStatus,
      updatedAt: nowIso,
      lastContactedAt: nowIso,
      lastFollowUpChannel: touchChannel,
      followUpCount: nextCount,
      followUpCadenceDays:
        typeof nextFollowUpDays === 'number' && nextFollowUpDays > 0
          ? nextFollowUpDays
          : current.followUpCadenceDays || 2,
      followUpCompleted: nextDate === null,
      nextFollowUpAt: nextDate,
      nextAction:
        nextAction?.trim() ||
        suggestNextAction(
          nextStatus,
          nextCount,
          Boolean(current.recruiterEmail),
          Boolean(current.recruiterPhone)
        ),
      followUpLogs: [logItem, ...(current.followUpLogs || [])].slice(0, 30),
      notes: note?.trim() ? note.trim() : current.notes,
      timeline: [
        {
          id: `evt_${Date.now()}`,
          timestamp: nowIso,
          type: 'FOLLOW_UP',
          title: `ফলো-আপ #${nextCount} (${touchChannel}) সম্পন্ন`,
          detail: logItem.note,
        },
        ...current.timeline,
      ],
    };

    store.applications[idx] = updated;
    saveStore(store);

    res.json({
      application: updated,
      applications: store.applications,
      jobs: buildEvaluatedJobs(store),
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
          const nextCount = (current.followUpCount || 0) + 1;
          current.followUpCount = nextCount;
          current.lastContactedAt = entry.createdAt;
          current.lastFollowUpChannel = 'Email';
          const cadence = current.followUpCadenceDays || store.profile.followUpCadenceDays || 2;
          current.nextFollowUpAt = addBusinessDaysIso(new Date(), cadence);
          current.nextAction = suggestNextAction(
            current.status,
            nextCount,
            Boolean(current.recruiterEmail),
            Boolean(current.recruiterPhone)
          );
          current.followUpLogs = [
            {
              id: `flog_${Date.now()}`,
              timestamp: entry.createdAt,
              channel: 'Email' as FollowUpChannel,
              note: `Gmail sent to ${entry.recipient}: ${entry.subject}`,
            },
            ...(current.followUpLogs || []),
          ].slice(0, 30);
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
