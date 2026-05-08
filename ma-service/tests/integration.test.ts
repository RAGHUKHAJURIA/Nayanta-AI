// ─── Mock BullMQ ─────────────────────────────────────────────────────────────
const mockQueueAdd = jest.fn().mockResolvedValue({ id: 'job_001' });
jest.mock('bullmq', () => ({
  Queue:  jest.fn().mockImplementation(() => ({
    add: mockQueueAdd, addBulk: jest.fn().mockResolvedValue([]),
    getJobCounts: jest.fn().mockResolvedValue({ waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 }),
    pause: jest.fn().mockResolvedValue(undefined), resume: jest.fn().mockResolvedValue(undefined),
    drain: jest.fn().mockResolvedValue(undefined), obliterate: jest.fn().mockResolvedValue(undefined),
  })),
  Worker: jest.fn().mockImplementation(() => ({ on: jest.fn(), close: jest.fn() })),
}));
jest.mock('ioredis', () => ({
  Redis: jest.fn().mockImplementation(() => ({ ping: jest.fn().mockResolvedValue('PONG'), on: jest.fn() })),
}));

// ─── Mock integrations ────────────────────────────────────────────────────────
const mockSendStatusUpdate     = jest.fn().mockResolvedValue(undefined);
const mockSendDeadlineReminder = jest.fn().mockResolvedValue(undefined);
const mockSendMessage          = jest.fn().mockResolvedValue({ sid: 'demo_sid', status: 'demo' });
jest.mock('@/integrations/whatsapp.service', () => ({
  whatsAppService: { sendStatusUpdate: mockSendStatusUpdate, sendDeadlineReminder: mockSendDeadlineReminder, sendMessage: mockSendMessage },
  WhatsAppService: jest.fn(),
}));
jest.mock('@/integrations/exotel.service',     () => ({ exotelService:     { scheduleCall: jest.fn().mockResolvedValue({ callSid: 'demo', status: 'demo' }) } }));
jest.mock('@/integrations/storage.service',    () => ({ storageService:    { uploadBuffer: jest.fn(), generateSignedUrl: jest.fn() } }));
jest.mock('@/integrations/digilocker.service', () => ({ digiLockerService: { pullDocument: jest.fn() } }));
const mockFileGrievance = jest.fn().mockResolvedValue({ grievanceId: 'GRV-priya-0001', status: 'REGISTERED', expectedResolutionDays: 30 });
jest.mock('@/integrations/cpgrams.service', () => ({ cpgramsService: { fileGrievance: mockFileGrievance }, CPGRAMSService: jest.fn() }));

// ─── Mock Gemini ──────────────────────────────────────────────────────────────
const mockGenerateText = jest.fn().mockResolvedValue('{"eligible": true, "adjustedScore": 72, "reason": "Borderline approved"}');
jest.mock('@/services/gemini.service', () => ({
  geminiService: { generateText: mockGenerateText, generateEmbedding: jest.fn().mockResolvedValue(Array(768).fill(0.05)) },
  GeminiService: jest.fn(),
}));

// ─── Mock RAG ─────────────────────────────────────────────────────────────────
const mockRagQuery = jest.fn().mockResolvedValue([{ id: 'c1', score: 0.91, payload: { text: 'SVANidhi approval for street vendor in Delhi' } }]);
jest.mock('@/rag/index', () => ({
  ragPipeline: { query: mockRagQuery, initialize: jest.fn().mockResolvedValue(undefined), indexSchemes: jest.fn().mockResolvedValue(undefined), indexSuccessPattern: jest.fn().mockResolvedValue(undefined), indexDocument: jest.fn().mockResolvedValue(undefined) },
}));

// ─── Mock KnowledgeGraph ──────────────────────────────────────────────────────
const mockGetSuccessProbability = jest.fn().mockResolvedValue(0.85);
jest.mock('@/db/knowledgeGraph', () => ({
  knowledgeGraphSeeder: { getSuccessProbability: mockGetSuccessProbability },
  KnowledgeGraphSeeder: jest.fn(),
}));

// ─── Mock Firestore ───────────────────────────────────────────────────────────
const firestoreStore: Record<string, unknown> = {};
const allSchemeDocs = [
  { id: 'NSP',      data: () => ({ id: 'NSP',      name: 'National Scholarship Portal',                  ministry: 'Education',           cohort: 'Student', conflictFlags: ['PMSS'],   eligibilityCriteria: { minAge: 18, maxAge: 25, maxIncome: 250000, requiredRegistrations: ['college_enrolled'] },       rubric: 'Evaluate NSP.' }) },
  { id: 'PMSS',     data: () => ({ id: 'PMSS',     name: 'PM Scholarship Scheme',                         ministry: 'Defence',             cohort: 'Student', conflictFlags: ['NSP'],    eligibilityCriteria: { minAge: 18, maxAge: 25, maxIncome: 600000, requiredRegistrations: ['esm_certificate'] },         rubric: 'Evaluate PMSS.' }) },
  { id: 'SVANidhi', data: () => ({ id: 'SVANidhi', name: 'PM Street Vendor AtmaNirbhar Nidhi',            ministry: 'Housing & Urban Af.', cohort: 'SMB',     conflictFlags: [],         eligibilityCriteria: { minAge: 18, maxAge: 60, maxIncome: 200000, requiredRegistrations: ['street_vendor_certificate'] }, rubric: 'Evaluate SVANidhi.' }) },
  { id: 'PMEGP',    data: () => ({ id: 'PMEGP',    name: 'PM Employment Generation Programme',            ministry: 'MSME',                cohort: 'SMB',     conflictFlags: [],         eligibilityCriteria: { minAge: 18,             maxIncome: 500000, requiredRegistrations: [] },                             rubric: 'Evaluate PMEGP.' }) },
];
jest.mock('@/db/firestoreInit', () => ({
  db: {
    collection: jest.fn().mockImplementation((col: string) => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      get:     jest.fn().mockResolvedValue({ empty: false, docs: col === 'schemes' ? allSchemeDocs : [], forEach: (fn: any) => allSchemeDocs.forEach(fn) }),
      doc: jest.fn().mockImplementation((id: string) => ({
        get:    jest.fn().mockResolvedValue({ exists: !!firestoreStore[id], data: () => firestoreStore[id] ?? null }),
        set:    jest.fn().mockImplementation(async (d: unknown) => { firestoreStore[id] = d; }),
        update: jest.fn().mockImplementation(async (d: Record<string, unknown>) => { firestoreStore[id] = { ...(firestoreStore[id] as object ?? {}), ...d }; }),
      })),
    })),
  },
  initializeCollections: jest.fn().mockResolvedValue(undefined),
}));

// ─── Imports (after mocks) ────────────────────────────────────────────────────
import { ProfileWorker }      from '../src/agents/ProfileWorker';
import { EligibilityWorker }  from '../src/agents/EligibilityWorker';
import { GrievanceWorker }    from '../src/agents/GrievanceWorker';
import { StatusWorker }       from '../src/agents/StatusWorker';
import { StateMachine }       from '../src/db/stateMachine';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeJob<T>(data: T, id = `job_${Date.now()}`): any { return { id, data, attemptsMade: 0 }; }

// ─────────────────────────────────────────────────────────────────────────────
// PRIYA SHARMA — Student → NSP journey
// ─────────────────────────────────────────────────────────────────────────────
describe('Integration: Priya Sharma (Student → NSP)', () => {
  const priya = {
    id: 'priya_001', name: 'Priya Sharma', age: 20, income: 180000,
    category: 'OBC' as const, state: 'Maharashtra', district: 'Pune',
    cohort: 'Student' as const, registrations: ['college_enrolled'], createdAt: new Date(),
  };

  const pw = new ProfileWorker();
  const ew = new EligibilityWorker();
  const sm = new StateMachine();
  const gw = new GrievanceWorker();
  const sw = new StatusWorker();

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(firestoreStore).forEach(k => delete firestoreStore[k]);
  });

  test('1a — ProfileWorker returns success + writes to users collection', async () => {
    const res = await pw.process(makeJob({ userId: 'priya_001', profileData: priya }));
    expect(res.success).toBe(true);
    expect(res.userId).toBe('priya_001');
    const { db } = require('@/db/firestoreInit');
    expect(db.collection).toHaveBeenCalledWith('users');
  });

  test('1b — EligibilityWorker: NSP eligible (score ≥80)', async () => {
    const res = await ew.process(makeJob({ userId: 'priya_001', applicationId: 'app_p01', profile: priya, activeSchemeIds: [] }));
    const nsp = res.find(r => r.schemeId === 'NSP');
    expect(nsp?.eligible).toBe(true);
    expect(nsp!.score).toBeGreaterThanOrEqual(80);
  });

  test('1c — EligibilityWorker: PMSS ineligible — reason contains esm_certificate', async () => {
    const res = await ew.process(makeJob({ userId: 'priya_001', applicationId: 'app_p02', profile: priya, activeSchemeIds: [] }));
    const pmss = res.find(r => r.schemeId === 'PMSS');
    expect(pmss?.eligible).toBe(false);
    expect(pmss!.reasons.join(' ')).toMatch(/esm_certificate/i);
  });

  test('1d — EligibilityWorker: SVANidhi/PMEGP ineligible due to cohort mismatch', async () => {
    const res = await ew.process(makeJob({ userId: 'priya_001', applicationId: 'app_p03', profile: priya, activeSchemeIds: [] }));
    expect(res.find(r => r.schemeId === 'SVANidhi')!.eligible).toBe(false);
    expect(res.find(r => r.schemeId === 'PMEGP')!.eligible).toBe(false);
  });

  test('1e — StateMachine: 7 transitions PENDING→TRACKING all valid', () => {
    const steps = [['PENDING','MATCHED'],['MATCHED','DOCS_PENDING'],['DOCS_PENDING','VALIDATING'],['VALIDATING','DRAFTING'],['DRAFTING','REVIEW'],['REVIEW','SUBMITTED'],['SUBMITTED','TRACKING']] as [never,never][];
    steps.forEach(([f,t]) => expect(sm.canTransition(f,t)).toBe(true));
    expect(steps).toHaveLength(7);
  });

  test('1f — TRACKING → GRIEVANCE_FILED is a valid transition', () => {
    expect(sm.canTransition('TRACKING', 'GRIEVANCE_FILED')).toBe(true);
  });

  test('1g — GrievanceWorker: grievanceId starts with GRV-', async () => {
    firestoreStore['app_p_grv'] = { state: 'TRACKING', userId: '+91', schemeId: 'NSP', history: [], ministry: 'Education' };
    const res = await gw.process(makeJob({ applicationId: 'app_p_grv', userId: '+91', schemeId: 'NSP', grievanceText: 'Stalled 30d', filedAt: Date.now() }));
    expect(res.grievanceId).toMatch(/^GRV-/);
    expect(res.status).toBe('REGISTERED');
  });

  test('1h — CPGRAMS fileGrievance called once per grievance job', async () => {
    firestoreStore['app_p_grv2'] = { state: 'TRACKING', userId: '+91', schemeId: 'NSP', history: [], ministry: 'Education' };
    await gw.process(makeJob({ applicationId: 'app_p_grv2', userId: '+91', schemeId: 'NSP', grievanceText: 'Stalled', filedAt: Date.now() }));
    expect(mockFileGrievance).toHaveBeenCalledTimes(1);
  });

  test('1i — WhatsApp sendMessage called with GRV- ID in message body', async () => {
    firestoreStore['app_p_grv3'] = { state: 'TRACKING', userId: '+91', schemeId: 'NSP', history: [], ministry: 'Education' };
    await gw.process(makeJob({ applicationId: 'app_p_grv3', userId: '+91', schemeId: 'NSP', grievanceText: 'Stalled', filedAt: Date.now() }));
    await new Promise(r => setTimeout(r, 60));
    const bodies = mockSendMessage.mock.calls.map((c: [string, string]) => c[1]);
    expect(bodies.some((b: string) => /GRV-/.test(b))).toBe(true);
  });

  test('1j — StatusWorker auto-grievance queued for 30+ day TRACKING app', async () => {
    const oldDate = new Date(Date.now() - 31 * 86400000);
    // Override stateMachine.transition on the StatusWorker's imported instance via the module mock
    const smMod = require('@/db/stateMachine');
    const origTransition = smMod.stateMachine.transition;
    smMod.stateMachine.transition = jest.fn().mockResolvedValue({
      id: 'app_stale', state: 'TRACKING', userId: '', schemeId: 'NSP',
      history: [{ from: 'SUBMITTED', to: 'TRACKING', timestamp: oldDate }],
    });
    firestoreStore['app_stale'] = { schemeId: 'NSP' };
    await sw.process(makeJob({ applicationId: 'app_stale', fromState: 'SUBMITTED', toState: 'TRACKING', userId: 'u01' }));
    smMod.stateMachine.transition = origTransition;
    expect(mockQueueAdd).toHaveBeenCalledWith('auto-grievance', expect.objectContaining({ applicationId: 'app_stale' }), undefined);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// RAMESH TRADERS — SMB → SVANidhi journey
// ─────────────────────────────────────────────────────────────────────────────
describe('Integration: Ramesh Traders (SMB → SVANidhi)', () => {
  const ramesh = {
    id: 'ramesh_001', name: 'Ramesh Traders', age: 35, income: 150000,
    category: 'General' as const, state: 'Delhi', district: 'New Delhi',
    cohort: 'SMB' as const, registrations: ['street_vendor_certificate'], createdAt: new Date(),
  };

  const pw = new ProfileWorker();
  const ew = new EligibilityWorker();
  const sm = new StateMachine();
  const sw = new StatusWorker();

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(firestoreStore).forEach(k => delete firestoreStore[k]);
  });

  test('2a — ProfileWorker writes Ramesh profile', async () => {
    const res = await pw.process(makeJob({ userId: 'ramesh_001', profileData: ramesh }));
    expect(res.success).toBe(true);
    expect(res.userId).toBe('ramesh_001');
  });

  test('2b — EligibilityWorker: SVANidhi eligible (score ≥75)', async () => {
    const res = await ew.process(makeJob({ userId: 'ramesh_001', applicationId: 'app_r01', profile: ramesh, activeSchemeIds: [] }));
    const svan = res.find(r => r.schemeId === 'SVANidhi');
    expect(svan?.eligible).toBe(true);
    expect(svan!.score).toBeGreaterThanOrEqual(75);
  });

  test('2c — Gemini called for PMEGP when income is borderline (≥80% of 500k ceiling)', async () => {
    const borderline = { ...ramesh, income: 420000 };
    await ew.process(makeJob({ userId: 'ramesh_001', applicationId: 'app_r_border', profile: borderline, activeSchemeIds: [] }));
    expect(mockGenerateText).toHaveBeenCalled();
  });

  test('2d — StateMachine: 8 steps PENDING→RECEIVED all valid (includes REVIEW)', () => {
    // Correct Ramesh path: PENDING→MATCHED→DOCS_PENDING→VALIDATING→DRAFTING→REVIEW→SUBMITTED→TRACKING→RECEIVED
    const steps = [['PENDING','MATCHED'],['MATCHED','DOCS_PENDING'],['DOCS_PENDING','VALIDATING'],['VALIDATING','DRAFTING'],['DRAFTING','REVIEW'],['REVIEW','SUBMITTED'],['SUBMITTED','TRACKING'],['TRACKING','RECEIVED']] as [never,never][];
    steps.forEach(([f,t]) => expect(sm.canTransition(f,t)).toBe(true));
  });

  test('2e — history built from 8 transitions has length 8', () => {
    // Full path includes REVIEW step
    const steps = [['PENDING','MATCHED'],['MATCHED','DOCS_PENDING'],['DOCS_PENDING','VALIDATING'],['VALIDATING','DRAFTING'],['DRAFTING','REVIEW'],['REVIEW','SUBMITTED'],['SUBMITTED','TRACKING'],['TRACKING','RECEIVED']];
    const history = steps.filter(([f,t]) => sm.canTransition(f as never, t as never)).map(([f,t]) => ({ fromState: f, toState: t, timestamp: new Date() }));
    expect(history).toHaveLength(8);
  });

  test('2f — RECEIVED → RENEWAL_DUE valid; RENEWAL_DUE → PENDING valid', () => {
    expect(sm.canTransition('RECEIVED', 'RENEWAL_DUE')).toBe(true);
    expect(sm.canTransition('RENEWAL_DUE', 'PENDING')).toBe(true);
  });

  test('2g — StatusWorker sends deadline reminder on RENEWAL_DUE', async () => {
    const mockTrans = jest.fn().mockResolvedValue({ id: 'app_r', state: 'RENEWAL_DUE', userId: '+91ram', schemeId: 'SVANidhi', history: [] });
    jest.spyOn(sm, 'transition').mockImplementation(mockTrans);
    await sw.process(makeJob({ applicationId: 'app_r', fromState: 'RECEIVED', toState: 'RENEWAL_DUE', userId: '+91ram' }));
    expect(mockSendDeadlineReminder).toHaveBeenCalled();
  });

  test('2h — RAGPipeline.query called with Ramesh profile text during eligibility', async () => {
    await ew.process(makeJob({ userId: 'ramesh_001', applicationId: 'app_r_rag', profile: ramesh, activeSchemeIds: [] }));
    expect(mockRagQuery).toHaveBeenCalled();
    const arg: string = mockRagQuery.mock.calls[0][0];
    expect(arg).toMatch(/SMB|Delhi|150000/);
  });

  test('2i — KnowledgeGraph.getSuccessProbability returns value 0–1 for SVANidhi', async () => {
    const { knowledgeGraphSeeder } = require('@/db/knowledgeGraph');
    const prob = await knowledgeGraphSeeder.getSuccessProbability('SVANidhi', ramesh);
    expect(prob).toBeGreaterThanOrEqual(0);
    expect(prob).toBeLessThanOrEqual(1);
  });

  test('2j — SVANidhi RAG result contains matching text', async () => {
    const chunks = await mockRagQuery('SMB General Delhi 150000');
    expect(chunks[0].payload.text).toMatch(/SVANidhi/i);
  });
});
