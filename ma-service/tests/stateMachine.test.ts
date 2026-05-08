// ─── Mock BullMQ (StatusQueue uses it) ───────────────────────────────────────
jest.mock('bullmq', () => ({
  Queue:  jest.fn().mockImplementation(() => ({
    add:          jest.fn().mockResolvedValue({ id: 'job_1' }),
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
  Redis: jest.fn().mockImplementation(() => ({
    ping: jest.fn().mockResolvedValue('PONG'),
    on:   jest.fn(),
  })),
}));

// ─── Mock WhatsApp service ────────────────────────────────────────────────────
const mockSendStatusUpdate = jest.fn().mockResolvedValue(undefined);
const mockSendMessage      = jest.fn().mockResolvedValue({ sid: 'demo_sid', status: 'demo' });

jest.mock('@/integrations/whatsapp.service', () => ({
  whatsAppService: {
    sendStatusUpdate:    mockSendStatusUpdate,
    sendMessage:         mockSendMessage,
    sendDeadlineReminder:jest.fn().mockResolvedValue(undefined),
  },
  WhatsAppService: jest.fn(),
}));

// ─── Mock Firestore ───────────────────────────────────────────────────────────
const mockDocData: Record<string, Record<string, unknown>> = {};

const mockSet    = jest.fn().mockResolvedValue(undefined);
const mockUpdate = jest.fn().mockResolvedValue(undefined);

const makeDocRef = (id: string) => ({
  get: jest.fn().mockResolvedValue({
    exists: !!mockDocData[id],
    data:   () => mockDocData[id] ?? null,
  }),
  set:    mockSet,
  update: mockUpdate,
});

jest.mock('@/db/firestoreInit', () => ({
  db: {
    collection: jest.fn().mockReturnValue({
      doc: jest.fn().mockImplementation((id: string) => makeDocRef(id)),
    }),
    initializeApp: jest.fn(),
  },
  initializeCollections: jest.fn().mockResolvedValue(undefined),
}));

// ─── Imports ──────────────────────────────────────────────────────────────────
import { StateMachine, TRANSITIONS, STATES } from '../src/db/stateMachine';
import { ApplicationState } from '../src/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function sm() { return new StateMachine(); }

// ─── canTransition — all 13 valid edges ──────────────────────────────────────
describe('StateMachine.canTransition — valid transitions', () => {
  const machine = sm();

  const validEdges: [ApplicationState, ApplicationState][] = [
    ['PENDING',         'MATCHED'],
    ['PENDING',         'REJECTED'],
    ['MATCHED',         'DOCS_PENDING'],
    ['DOCS_PENDING',    'VALIDATING'],
    ['VALIDATING',      'DRAFTING'],
    ['VALIDATING',      'DOCS_PENDING'],
    ['DRAFTING',        'REVIEW'],
    ['REVIEW',          'SUBMITTED'],
    ['REVIEW',          'DRAFTING'],
    ['SUBMITTED',       'TRACKING'],
    ['TRACKING',        'RECEIVED'],
    ['TRACKING',        'GRIEVANCE_FILED'],
    ['GRIEVANCE_FILED', 'TRACKING'],
  ];

  test.each(validEdges)('%s → %s returns true', (from, to) => {
    expect(machine.canTransition(from, to)).toBe(true);
  });
});

// ─── canTransition — invalid edges ────────────────────────────────────────────
describe('StateMachine.canTransition — invalid transitions', () => {
  const machine = sm();

  test('PENDING → SUBMITTED returns false', () => {
    expect(machine.canTransition('PENDING', 'SUBMITTED')).toBe(false);
  });

  test('RECEIVED → REJECTED returns false', () => {
    expect(machine.canTransition('RECEIVED', 'REJECTED')).toBe(false);
  });

  test('REJECTED → PENDING returns false', () => {
    expect(machine.canTransition('REJECTED', 'PENDING')).toBe(false);
  });
});

// ─── Terminal state ───────────────────────────────────────────────────────────
describe('Terminal state: REJECTED', () => {
  test('REJECTED has no outbound transitions', () => {
    expect(TRANSITIONS['REJECTED']).toHaveLength(0);
  });

  test('canTransition from REJECTED to any state returns false', () => {
    const machine    = sm();
    const allStates  = Object.values(STATES) as ApplicationState[];
    allStates.forEach(s => {
      expect(machine.canTransition('REJECTED', s)).toBe(false);
    });
  });
});

// ─── transition() ─────────────────────────────────────────────────────────────
describe('StateMachine.transition()', () => {
  beforeEach(() => jest.clearAllMocks());

  test('valid transition calls Firestore set/update', async () => {
    // pre-populate mock state so .get() sees it as non-existing → triggers set
    const machine = sm();
    await machine.transition('app_001', 'PENDING', 'MATCHED', 'eligibility confirmed');
    // Either set or update called (depends on doc existence)
    expect(mockSet.mock.calls.length + mockUpdate.mock.calls.length).toBeGreaterThanOrEqual(1);
  });

  test('invalid transition throws', async () => {
    const machine = sm();
    await expect(
      machine.transition('app_002', 'PENDING', 'SUBMITTED'),
    ).rejects.toThrow('Invalid transition');
  });

  test('WhatsApp notification dispatched after valid transition', async () => {
    const machine = sm();
    // Doc exists with userId
    mockDocData['app_003'] = { state: 'PENDING', userId: '+919876543210', schemeId: 'NSP', history: [] };

    // Override mock to return the doc
    const db = require('@/db/firestoreInit').db;
    (db.collection as jest.Mock).mockReturnValue({
      doc: jest.fn().mockReturnValue({
        get:    jest.fn().mockResolvedValue({ exists: true, data: () => mockDocData['app_003'] }),
        set:    mockSet,
        update: mockUpdate,
      }),
    });

    await machine.transition('app_003', 'PENDING', 'MATCHED', 'test');
    // WhatsApp is fire-and-forget; check it was called (or at least didn't throw)
    await new Promise(r => setTimeout(r, 50));
    expect(mockSendStatusUpdate).toHaveBeenCalled();
  });
});
