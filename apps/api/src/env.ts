import { z } from 'zod';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Not API_PORT: that name is already the legacy server's port, read by the web app's dev proxy. */
  /** Folder of the built web app (apps/web/dist). When it exists the API serves it too, so one service is the whole product. */
  WEB_DIST_DIR: z.string().optional(),
  API_LISTEN_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url().default('postgres://ledgora:ledgora@localhost:5432/ledgora'),
  APP_URL: z.string().url().default('http://localhost:5173'),
  /** SaaS billing (Razorpay subscriptions). All empty = checkout answers "billing is not set up"; plans still apply. */
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  /** Razorpay plan ids: "silver:month=plan_x,silver:year=plan_y,gold:month=plan_z,gold:year=plan_w". */
  RAZORPAY_PLAN_IDS: z.string().optional(),
  /** A new business starts with the accounting ledger and Cash & Bank switched on. Off only in tests that assume a bare account. */
  LEDGER_ON_SIGNUP: bool.default(true),
  /** GST Suvidha Provider for e-invoice (IRN), e-way bill and GSTN upload. off = the manual route only; sandbox = a built-in stand-in for trying it; http = a real provider behind docs/GSP_INTEGRATION.md. */
  GSP_MODE: z.enum(['off', 'sandbox', 'http']).default('off'),
  GSP_BASE_URL: z.string().url().optional(),
  GSP_API_KEY: z.string().optional(),
  /** Where data-protection requests (access, correction, erasure) are mailed. Empty = they are only recorded in the audit log. */
  SUPPORT_EMAIL: z.string().optional(),
  /** The e-mail addresses (comma separated) of the people who run this installation. They alone see the Platform admin page (subscribers, plans, e-mails). The address must be confirmed. */
  PLATFORM_ADMIN_EMAILS: z.string().default(''),
  /** Who issues the GST invoice for a Ledgora subscription. Leave the GSTIN empty until registered: the invoice is then a bill of supply. */
  SELLER_NAME: z.string().default('Ledgora'),
  SELLER_GSTIN: z.string().optional(),
  SELLER_STATE: z.string().default('Tamil Nadu'),
  SELLER_ADDRESS: z.string().default(''),
  /** GST rate on the software subscription (SAC 998431). */
  SELLER_GST_RATE: z.coerce.number().min(0).max(40).default(18),
  /** Public address of this API; Better Auth builds e-mail links and cookie scope from it. */
  API_URL: z.string().url().optional(),
  /** Extra browser origins (comma separated) allowed to call the API with cookies, besides APP_URL. */
  ALLOWED_ORIGINS: z.string().default(''),
  /** Signs sessions and one-time tokens. Generate with: openssl rand -base64 32 */
  AUTH_SECRET: z.string().min(32).default('dev-only-auth-secret-change-me-0123456789'),
  /** Off only in tests; a password account must prove its e-mail before it can sign in. */
  REQUIRE_EMAIL_VERIFICATION: bool.default(true),
  SESSION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** Honour X-Forwarded-For. Turn on only behind a proxy you control, or callers can fake their IP. */
  TRUST_PROXY: bool.default(false),
  /** How many proxies of yours sit in front of the API; the client address is that many entries from the right of X-Forwarded-For. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(1).max(10).default(1),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('Ledgora <no-reply@ledgora.local>'),
  SMTP_URL: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  /** Key the server derives per-organization passwords from for scheduled backups. Falls back to AUTH_SECRET; set it to rotate independently. */
  BACKUP_ENCRYPTION_KEY: z.string().min(16).optional(),
  /** The software id the Income Tax Department assigns to a program that creates ITR JSON files (SW + 8 digits). */
  ITR_SW_CODE: z
    .string()
    .regex(/^SW[0-9]{8}$/)
    .optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /**
   * IFSC directory for the bank-branch lookup (Razorpay's open IFSC API). The API server calls it, never the browser
   * (the app's CSP allows no third-party connections). Set it to `off` to work offline: only the bundled bank names are
   * used. (An empty value means "not set" here, like every variable, so it would fall back to the default.)
   */
  IFSC_API_URL: z.string().default('https://ifsc.razorpay.com'),
  /** Sends scheduled report e-mails (weekly / monthly) from this process. Off in tests and on a replica that should not send. */
  REPORT_SCHEDULER: bool.default(true),
  /** An API call slower than this many milliseconds is logged as `[slow]` (0 turns it off). Every call also answers a Server-Timing header. */
  SLOW_REQUEST_MS: z.coerce.number().int().min(0).default(1000),
  RATE_LIMIT_ENABLED: bool.default(true),
  RATE_LIMIT_API_PER_MIN: z.coerce.number().int().min(1).default(1500),
  RATE_LIMIT_LOGIN_PER_MIN: z.coerce.number().int().min(1).default(10),
  RATE_LIMIT_OTP_PER_10MIN: z.coerce.number().int().min(1).default(5),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  /** Without S3 settings the API stores files on disk here (development only, unless ALLOW_LOCAL_FILES=true). */
  LOCAL_FILES_DIR: z.string().default('.local-files'),
  ALLOW_LOCAL_FILES: bool.default(false),
  FILE_SIGNING_SECRET: z.string().min(16).default('dev-only-signing-secret-change-me'),
  /** How many milliseconds a session and a member's role are remembered between calls (0 = look them up every time). */
  AUTH_CACHE_MS: z.coerce.number().int().min(0).max(60_000).default(10_000),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  RUN_MIGRATIONS: bool.default(false),
});

export type AppEnv = z.infer<typeof schema>;

/** Reads and validates the environment once, so a bad value stops the boot with one clear message. */
export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  // `.env.example` lists optional settings as `NAME=` (empty); an empty value means "not set".
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''));
  // Hosts such as Railway name the port PORT.
  if (cleaned.API_LISTEN_PORT === undefined && cleaned.PORT) cleaned.API_LISTEN_PORT = cleaned.PORT;
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join('\n')}`);
  }
  const env = parsed.data;
  // A forgotten NODE_ENV must not turn a deployed server into one that signs sessions with a public default.
  const localDb = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(env.DATABASE_URL);
  if (env.NODE_ENV !== 'test' && !localDb) {
    for (const name of ['AUTH_SECRET', 'FILE_SIGNING_SECRET'] as const)
      if (env[name].startsWith('dev-only'))
        throw new Error(`Invalid environment:\n  ${name} must be set (the database is not local)`);
  }
  if (env.NODE_ENV === 'production') {
    if (env.AUTH_SECRET.startsWith('dev-only'))
      throw new Error('Invalid environment:\n  AUTH_SECRET must be set in production');
    if (!env.REQUIRE_EMAIL_VERIFICATION)
      console.warn(
        '[env] REQUIRE_EMAIL_VERIFICATION is off: new accounts sign in without confirming their e-mail',
      );
    if (env.FILE_SIGNING_SECRET.startsWith('dev-only')) {
      throw new Error('Invalid environment:\n  FILE_SIGNING_SECRET must be set in production');
    }
    const hasS3 = !!(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY);
    if (!hasS3 && !env.ALLOW_LOCAL_FILES) {
      console.warn(
        '[env] S3_* storage is not configured in production; falling back to local disk (ephemeral across deploys). Set S3_* or ALLOW_LOCAL_FILES=true explicitly.',
      );
    }
    if (!env.BACKUP_ENCRYPTION_KEY) {
      console.warn(
        '[env] BACKUP_ENCRYPTION_KEY is not set; scheduled backups share AUTH_SECRET and rotating AUTH_SECRET will break decryption.',
      );
    }
  }
  return env;
}
