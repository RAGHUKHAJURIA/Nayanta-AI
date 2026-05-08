// ─── Mock twilio before imports ───────────────────────────────────────────────
jest.mock('twilio', () => {
  const create = jest.fn().mockResolvedValue({ sid: 'real_sid', status: 'sent' });
  const mockClient = { messages: { create } };
  return jest.fn().mockReturnValue(mockClient);
});

// ─── Mock axios before imports ────────────────────────────────────────────────
jest.mock('axios', () => ({
  post: jest.fn().mockResolvedValue({ data: { Call: { Sid: 'real_call', Status: 'queued' } } }),
  get:  jest.fn().mockResolvedValue({ data: { Call: { Status: 'completed', Duration: '90' } } }),
}));

// ─── Mock @google-cloud/storage before imports ────────────────────────────────
jest.mock('@google-cloud/storage', () => ({
  Storage: jest.fn().mockImplementation(() => ({
    bucket: jest.fn().mockReturnValue({
      upload:      jest.fn().mockResolvedValue([{}]),
      file:        jest.fn().mockReturnValue({
        save:         jest.fn().mockResolvedValue(undefined),
        download:     jest.fn().mockResolvedValue(undefined),
        delete:       jest.fn().mockResolvedValue(undefined),
        getSignedUrl: jest.fn().mockResolvedValue(['https://signed.url/test']),
        exists:       jest.fn().mockResolvedValue([true]),
      }),
    }),
  })),
}));

// ─── Force demo mode for all services ────────────────────────────────────────
// Do NOT set real credentials — tests must run without any external calls
delete process.env.TWILIO_ACCOUNT_SID;
delete process.env.EXOTEL_API_KEY;
delete process.env.FIREBASE_PROJECT_ID;

// ─── Imports (after mocks + env wipe) ────────────────────────────────────────
import { WhatsAppService }    from '../src/integrations/whatsapp.service';
import { ExotelService }      from '../src/integrations/exotel.service';
import { DigiLockerService }  from '../src/integrations/digilocker.service';
import { CPGRAMSService }     from '../src/integrations/cpgrams.service';
import { StorageService }     from '../src/integrations/storage.service';

// ─── Shared instances (constructed after env is cleared) ─────────────────────
const whatsapp    = new WhatsAppService();
const exotel      = new ExotelService();
const digilocker  = new DigiLockerService();
const cpgrams     = new CPGRAMSService();
const storage     = new StorageService();

// ─── WhatsAppService ──────────────────────────────────────────────────────────
describe('WhatsAppService', () => {
  test('sendMessage — demo mode returns { sid: demo_sid, status: demo }', async () => {
    const result = await whatsapp.sendMessage('+919876543210', 'Hello demo');
    expect(result).toEqual({ sid: 'demo_sid', status: 'demo' });
  });

  test('sendStatusUpdate — logs without throwing; message contains applicationId and newState', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    await whatsapp.sendStatusUpdate('+919876543210', 'APP-001', 'APPROVED', 'NSP');
    const logged = logSpy.mock.calls.flat().join(' ');
    expect(logged).toContain('APP-001');
    expect(logged).toContain('APPROVED');
    logSpy.mockRestore();
  });

  test('sendDeadlineReminder — message contains daysLeft', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    await whatsapp.sendDeadlineReminder('+919876543210', 'APP-002', 7, 'SVANidhi');
    const logged = logSpy.mock.calls.flat().join(' ');
    expect(logged).toContain('7');
    expect(logged).toContain('SVANidhi');
    logSpy.mockRestore();
  });
});

// ─── DigiLockerService ────────────────────────────────────────────────────────
describe('DigiLockerService', () => {
  test('pullDocument — returns success: true and a documentUrl', async () => {
    const result = await digilocker.pullDocument('user_001', 'aadhaar');
    expect(result.success).toBe(true);
    expect(typeof result.documentUrl).toBe('string');
    expect(result.documentUrl.length).toBeGreaterThan(0);
    expect(result.metadata).toHaveProperty('issuedBy');
    expect(result.metadata).toHaveProperty('verifiedAt');
  });

  test('pullDocument — returns data for income_certificate', async () => {
    const result = await digilocker.pullDocument('user_002', 'income_certificate');
    expect(result.success).toBe(true);
    expect(result.metadata.issuedBy).toBe('Revenue Department');
  });

  test('verifyDocument — returns valid: true, confidence >= 0.9', async () => {
    const result = await digilocker.verifyDocument('https://storage.demo/doc.pdf', 'aadhaar');
    expect(result.valid).toBe(true);
    expect(result.confidence).toBeGreaterThanOrEqual(0.9);
    expect(result.extractedFields).toHaveProperty('aadhaarNumber');
  });

  test('getAvailableDocuments — returns non-empty array', async () => {
    const docs = await digilocker.getAvailableDocuments('user_001');
    expect(Array.isArray(docs)).toBe(true);
    expect(docs.length).toBeGreaterThan(0);
    expect(docs).toContain('aadhaar');
  });
});

// ─── CPGRAMSService ───────────────────────────────────────────────────────────
describe('CPGRAMSService', () => {
  test('fileGrievance — grievanceId starts with GRV-, expectedResolutionDays: 30', async () => {
    const result = await cpgrams.fileGrievance({
      userId:        'u_001',
      applicationId: 'APP-001',
      schemeId:      'NSP',
      grievanceText: 'Documents rejected incorrectly',
      ministry:      'Education',
    });
    expect(result.grievanceId).toMatch(/^GRV-/);
    expect(result.status).toBe('REGISTERED');
    expect(result.expectedResolutionDays).toBe(30);
  });

  test('getGrievanceStatus — returns a valid status from allowed set', async () => {
    const allowed = ['REGISTERED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'];
    const result  = await cpgrams.getGrievanceStatus('GRV-1234567890-5678');
    expect(allowed).toContain(result.status);
    expect(result.grievanceId).toBe('GRV-1234567890-5678');
    expect(typeof result.lastUpdated).toBe('number');
    expect(typeof result.remarks).toBe('string');
  });

  test('escalateGrievance — returns { success: true }', async () => {
    const result = await cpgrams.escalateGrievance('GRV-001', 'No response in 30 days');
    expect(result.success).toBe(true);
    expect(result.escalatedTo).toBe('Joint Secretary Level');
  });
});

// ─── StorageService ───────────────────────────────────────────────────────────
describe('StorageService', () => {
  test('uploadFile — demo mode URL contains destinationPath', async () => {
    const result = await storage.uploadFile('/tmp/test.pdf', 'docs/test.pdf', 'application/pdf');
    expect(result.url).toContain('docs/test.pdf');
    expect(typeof result.size).toBe('number');
  });

  test('uploadBuffer — demo mode URL contains destinationPath', async () => {
    const buf    = Buffer.from('test data');
    const result = await storage.uploadBuffer(buf, 'uploads/buffer.pdf', 'application/pdf');
    expect(result.url).toContain('uploads/buffer.pdf');
    expect(result.size).toBe(buf.length);
  });

  test('generateSignedUrl — demo mode returns a string URL', async () => {
    const url = await storage.generateSignedUrl('docs/secret.pdf', 60);
    expect(typeof url).toBe('string');
    expect(url.length).toBeGreaterThan(0);
  });

  test('fileExists — demo mode returns true', async () => {
    const exists = await storage.fileExists('docs/test.pdf');
    expect(exists).toBe(true);
  });
});

// ─── ExotelService ────────────────────────────────────────────────────────────
describe('ExotelService', () => {
  test('scheduleCall — demo mode returns callSid and status: demo', async () => {
    const result = await exotel.scheduleCall('+919876543210', '+918001234567', 'Follow-up on NSP application');
    expect(result.status).toBe('demo');
    expect(result.callSid).toContain('demo_call_');
  });

  test('getCallStatus — demo mode returns completed status object', async () => {
    const result = await exotel.getCallStatus('demo_call_123');
    expect(typeof result.status).toBe('string');
    expect(typeof result.duration).toBe('string');
    expect(result.status).toBe('completed');
  });

  test('scheduleFollowUp — demo mode does not throw', async () => {
    await expect(
      exotel.scheduleFollowUp('+919876543210', 'APP-003', 3),
    ).resolves.not.toThrow();
  });
});
