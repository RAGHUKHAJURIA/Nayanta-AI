// ─── Mock all external deps before any imports ────────────────────────────────

// BullMQ
const mockQueueAdd  = jest.fn().mockResolvedValue({ id: 'job_1' });
jest.mock('bullmq', () => ({
  Queue:  jest.fn().mockImplementation(() => ({
    add:          mockQueueAdd,
    addBulk:      jest.fn().mockResolvedValue([]),
    getJobCounts: jest.fn().mockResolvedValue({ waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 }),
    pause:        jest.fn().mockResolvedValue(undefined),
    resume:       jest.fn().mockResolvedValue(undefined),
    drain:        jest.fn().mockResolvedValue(undefined),
    obliterate:   jest.fn().mockResolvedValue(undefined),
  })),
  Worker: jest.fn().mockImplementation(() => ({ on: jest.fn(), close: jest.fn() })),
}));

jest.mock('ioredis', () => ({
  Redis: jest.fn().mockImplementation(() => ({ ping: jest.fn().mockResolvedValue('PONG'), on: jest.fn() })),
}));

// Firestore
const mockFirestoreData: Record<string, unknown> = {
  app_priya: {
    state:     'PENDING',
    userId:    '+919876543210',
    schemeId:  'NSP',
    schemeId2: 'PMSS',
    history:   [],
    ministry:  'Education',
  },
};

const mockDocSet    = jest.fn().mockResolvedValue(undefined);
const mockDocUpdate = jest.fn().mockResolvedValue(undefined);

// Schemes returned by SchemeLoader.loadAll() via Firestore collection.get()
const schemeDocs = [
  {
    id: 'NSP', data: () => ({
      id: 'NSP', name: 'National Scholarship Portal', ministry: 'Education',
      cohort: 'Student', conflictFlags: ['PMSS'],
      eligibilityCriteria: { minAge: 18, maxAge: 25, maxIncome: 250000, requiredRegistrations: ['college_enrolled'] },
      documentChecklist: ['Aadhaar'], rubric: 'Evaluate NSP eligibility strictly on income and age.',
    }),
  },
  {
    id: 'PMSS', data: () => ({
      id: 'PMSS', name: 'PM Scholarship Scheme', ministry: 'Defence',
      cohort: 'Student', conflictFlags: ['NSP'],
      eligibilityCriteria: { minAge: 18, maxAge: 25, maxIncome: 600000, requiredRegistrations: ['esm_certificate', 'college_enrolled'] },
      documentChecklist: ['Aadhaar'], rubric: 'Evaluate PMSS eligibility.',
    }),
  },
];

jest.mock('@/db/firestoreInit', () => ({
  db: {
    collection: jest.fn().mockImplementation((col: string) => ({
      get: jest.fn().mockResolvedValue({
        empty: false,
        docs:  col === 'schemes' ? schemeDocs : [],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        forEach: (fn: any) => schemeDocs.forEach(fn),
      }),
      doc: jest.fn().mockImplementation((id: string) => ({
        get: jest.fn().mockResolvedValue({
          exists: !!mockFirestoreData[id],
          data:   () => mockFirestoreData[id] ?? null,
        }),
        set:    mockDocSet,
        update: mockDocUpdate,
      })),
    })),
    batch: jest.fn().mockReturnValue({
      set:    jest.fn(),
      commit: jest.fn().mockResolvedValue(undefined),
    }),
  },
  initializeCollections: jest.fn().mockResolvedValue(undefined),
}));

// WhatsApp
const mockSendMsg      = jest.fn().mockResolvedValue({ sid: 'demo_sid', status: 'demo' });
const mockStatusUpdate = jest.fn().mockResolvedValue(undefined);
const mockDeadline     = jest.fn().mockResolvedValue(undefined);

jest.mock('@/integrations/whatsapp.service', () => ({
  whatsAppService: {
    sendMessage:         mockSendMsg,
    sendStatusUpdate:    mockStatusUpdate,
    sendDeadlineReminder:mockDeadline,
  },
  WhatsAppService: jest.fn(),
}));

// Exotel
const mockScheduleCall = jest.fn().mockResolvedValue({ callSid: 'demo_call', status: 'demo' });
jest.mock('@/integrations/exotel.service', () => ({
  exotelService: { scheduleCall: mockScheduleCall },
  ExotelService: jest.fn(),
}));

// CPGRAMS
const mockFileGrievance = jest.fn().mockResolvedValue({
  grievanceId: 'GRV-111-2222', status: 'REGISTERED', expectedResolutionDays: 30,
});
jest.mock('@/integrations/cpgrams.service', () => ({
  cpgramsService: { fileGrievance: mockFileGrievance },
  CPGRAMSService: jest.fn(),
}));

// Gemini
const mockGenerateText = jest.fn().mockResolvedValue(
  '{"eligible": true, "adjustedScore": 78, "reason": "Borderline approved"}',
);
jest.mock('@/services/gemini.service', () => ({
  geminiService:  { generateText: mockGenerateText, generateEmbedding: jest.fn().mockResolvedValue(Array(768).fill(0.1)) },
  GeminiService:  jest.fn(),
}));

// Qdrant / RAG
jest.mock('@/rag/index', () => ({
  ragPipeline: {
    query:               jest.fn().mockResolvedValue([]),
    initialize:          jest.fn().mockResolvedValue(undefined),
    indexSchemes:        jest.fn().mockResolvedValue(undefined),
    indexSuccessPattern: jest.fn().mockResolvedValue(undefined),
    indexDocument:       jest.fn().mockResolvedValue(undefined),
  },
}));

// StateMachine (for workers that call it)
const mockCanTransition = jest.fn().mockReturnValue(true);
const mockTransition    = jest.fn().mockResolvedValue({ id: 'app_001', state: 'GRIEVANCE_FILED', userId: '+91', schemeId: 'NSP', history: [] });
const mockGetCurrentState = jest.fn().mockResolvedValue('TRACKING');

jest.mock('@/db/stateMachine', () => ({
  stateMachine: {
    canTransition:   mockCanTransition,
    transition:      mockTransition,
    getCurrentState: mockGetCurrentState,
  },
  StateMachine: jest.fn(),
}));

// ─── Now import the workers ───────────────────────────────────────────────────
import { ProfileWorker }      from '../src/agents/ProfileWorker';
import { EligibilityWorker }  from '../src/agents/EligibilityWorker';
import { StatusWorker }       from '../src/agents/StatusWorker';
import { NotificationWorker } from '../src/agents/NotificationWorker';
import { GrievanceWorker }    from '../src/agents/GrievanceWorker';

// ─── Mock Job factory ─────────────────────────────────────────────────────────
function makeJob<T>(data: T, id = 'job_001'): { id: string; data: T; attemptsMade: number } {
  return { id, data, attemptsMade: 0 };
}

// ─── ProfileWorker ────────────────────────────────────────────────────────────
describe('ProfileWorker', () => {
  let worker: ProfileWorker;
  beforeAll(() => { worker = new ProfileWorker(); });
  beforeEach(() => jest.clearAllMocks());

  const validProfile = {
    id:            'u_001',
    name:          '  Priya  ',
    age:           20,
    income:        180000,
    category:      'OBC',
    state:         'Maharashtra',
    district:      'Pune',
    cohort:        'Student',
    registrations: ['college_enrolled'],
    createdAt:     new Date(),
  };

  test('validates and writes profile to Firestore', async () => {
    const job = makeJob({ userId: 'u_001', profileData: validProfile as never });
    const result = await worker.process(job as never);
    expect(result).toEqual({ success: true, userId: 'u_001' });
    expect(mockDocSet).toHaveBeenCalled();
  });

  test('rejects invalid profile — missing required field (id is empty)', async () => {
    const invalid = { ...validProfile, id: '' };
    const job = makeJob({ userId: 'u_bad', profileData: invalid as never });
    await expect(worker.process(job as never)).rejects.toThrow();
  });
});

// ─── EligibilityWorker ────────────────────────────────────────────────────────
describe('EligibilityWorker', () => {
  let worker: EligibilityWorker;
  beforeAll(() => { worker = new EligibilityWorker(); });
  beforeEach(() => jest.clearAllMocks());

  const priyaProfile = {
    id:            'u_priya',
    name:          'Priya',
    age:           20,
    income:        180000,
    category:      'OBC' as const,
    state:         'Maharashtra',
    district:      'Pune',
    cohort:        'Student' as const,
    registrations: ['college_enrolled'],
    createdAt:     new Date(),
  };

  test('returns ranked schemes for Priya profile', async () => {
    const job = makeJob({
      userId: 'u_priya', applicationId: 'app_priya',
      profile: priyaProfile, activeSchemeIds: [],
    });
    const results = await worker.process(job as never);
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);
    // Results sorted descending by score
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].score).toBeGreaterThanOrEqual(results[i].score);
    }
  });

  test('calls Gemini for borderline score (income near ceiling)', async () => {
    const borderlineProfile = { ...priyaProfile, income: 220000 };
    const job = makeJob({
      userId: 'u_priya', applicationId: 'app_borderline',
      profile: borderlineProfile, activeSchemeIds: ['NSP'],
    });
    await worker.process(job as never);
    // At 88% of ceiling, RuleEngine flags requiresGeminiEvaluation → Gemini called
    expect(mockGenerateText).toHaveBeenCalled();
  });
});

// ─── StatusWorker ─────────────────────────────────────────────────────────────
describe('StatusWorker', () => {
  let worker: StatusWorker;
  beforeAll(() => { worker = new StatusWorker(); });
  beforeEach(() => jest.clearAllMocks());

  test('calls stateMachine.transition with correct args', async () => {
    const job = makeJob({
      applicationId: 'app_001', fromState: 'PENDING',
      toState: 'MATCHED', userId: 'u_001', reason: 'test',
    });
    const result = await worker.process(job as never);
    expect(mockTransition).toHaveBeenCalledWith('app_001', 'PENDING', 'MATCHED', 'test');
    expect(result).toMatchObject({ applicationId: 'app_001', newState: 'MATCHED' });
  });

  test('auto-queues grievance when already 30+ days in TRACKING', async () => {
    // transition returns an app with a TRACKING history entry 31 days ago
    const oldTimestamp = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    mockTransition.mockResolvedValueOnce({
      id: 'app_track', state: 'TRACKING', userId: 'u_001', schemeId: 'NSP',
      history: [{ from: 'SUBMITTED', to: 'TRACKING', timestamp: oldTimestamp }],
    });
    const job = makeJob({
      applicationId: 'app_track', fromState: 'SUBMITTED',
      toState: 'TRACKING', userId: 'u_001',
    });
    await worker.process(job as never);
    // grievanceQueue.add should have been called — captured via mockQueueAdd
    // Queue.add signature: (name, data, opts?) — use expect.anything() for optional opts
    expect(mockQueueAdd).toHaveBeenCalledWith(
      'auto-grievance',
      expect.objectContaining({ applicationId: 'app_track' }),
      undefined,
    );
  });
});

// ─── NotificationWorker ───────────────────────────────────────────────────────
describe('NotificationWorker', () => {
  let worker: NotificationWorker;
  beforeAll(() => { worker = new NotificationWorker(); });
  beforeEach(() => jest.clearAllMocks());

  test('routes whatsapp channel → whatsAppService.sendMessage', async () => {
    const job = makeJob({
      userId: 'u_001', channel: 'whatsapp' as const,
      message: 'Your application was approved!', to: '+919876543210',
    });
    const result = await worker.process(job as never);
    expect(mockSendMsg).toHaveBeenCalledWith('+919876543210', 'Your application was approved!');
    expect(result).toEqual({ delivered: true, channel: 'whatsapp' });
  });

  test('routes call channel → exotelService.scheduleCall', async () => {
    const job = makeJob({
      userId: 'u_001', channel: 'call' as const,
      message: 'Follow-up call', to: '+919876543210',
    });
    const result = await worker.process(job as never);
    expect(mockScheduleCall).toHaveBeenCalled();
    expect(result).toEqual({ delivered: true, channel: 'call' });
  });
});

// ─── GrievanceWorker ──────────────────────────────────────────────────────────
describe('GrievanceWorker', () => {
  let worker: GrievanceWorker;
  beforeAll(() => { worker = new GrievanceWorker(); });
  beforeEach(() => jest.clearAllMocks());

  const grievanceJob = {
    applicationId: 'app_001', userId: '+919876543210',
    schemeId: 'NSP', grievanceText: 'Documents rejected', filedAt: Date.now(),
  };

  test('calls CPGRAMS and transitions state to GRIEVANCE_FILED', async () => {
    const job = makeJob(grievanceJob);
    const result = await worker.process(job as never);
    expect(mockFileGrievance).toHaveBeenCalled();
    expect(mockTransition).toHaveBeenCalledWith(
      'app_001', 'TRACKING', 'GRIEVANCE_FILED',
      expect.stringContaining('GRV-111-2222'),
    );
    expect(result).toMatchObject({ grievanceId: 'GRV-111-2222', status: 'REGISTERED' });
  });

  test('sends WhatsApp message containing grievance ID', async () => {
    const job = makeJob(grievanceJob);
    await worker.process(job as never);
    await new Promise(r => setTimeout(r, 30)); // let fire-and-forget settle
    expect(mockSendMsg).toHaveBeenCalledWith(
      '+919876543210',
      expect.stringContaining('GRV-111-2222'),
    );
  });
});
