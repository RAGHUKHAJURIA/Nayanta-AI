// Pure unit tests on RuleEngine — no mocks needed, no external deps
import { RuleEngine } from '../src/rules/RuleEngine';
import { Scheme, UserProfile } from '../src/types';

const engine = new RuleEngine();

// ─── Shared scheme fixtures ───────────────────────────────────────────────────
const NSP: Scheme = {
  id: 'NSP', name: 'National Scholarship Portal', ministry: 'Education', cohort: 'Student',
  eligibilityCriteria: { minAge: 18, maxAge: 25, maxIncome: 250000, requiredRegistrations: ['college_enrolled'] },
  documentChecklist: ['Aadhaar'], rubric: 'Evaluate NSP.', conflictFlags: ['PMSS'],
};

const PMSS: Scheme = {
  id: 'PMSS', name: 'PM Scholarship Scheme', ministry: 'Defence', cohort: 'Student',
  eligibilityCriteria: { minAge: 18, maxAge: 25, maxIncome: 600000, requiredRegistrations: ['esm_certificate'] },
  documentChecklist: ['Aadhaar'], rubric: 'Evaluate PMSS.', conflictFlags: ['NSP'],
};

const SVANidhi: Scheme = {
  id: 'SVANidhi', name: 'PM Street Vendor AtmaNirbhar Nidhi', ministry: 'Housing', cohort: 'SMB',
  eligibilityCriteria: { minAge: 18, maxAge: 60, maxIncome: 200000, requiredRegistrations: ['street_vendor_certificate'] },
  documentChecklist: ['Aadhaar'], rubric: 'Evaluate SVANidhi.', conflictFlags: [],
};

const PMEGP: Scheme = {
  id: 'PMEGP', name: 'PM Employment Generation Programme', ministry: 'MSME', cohort: 'SMB',
  eligibilityCriteria: { minAge: 18, maxIncome: 500000, requiredRegistrations: [] },
  documentChecklist: ['Aadhaar'], rubric: 'Evaluate PMEGP.', conflictFlags: [],
};

// ─── Base profiles ────────────────────────────────────────────────────────────
const studentBase: UserProfile = {
  id: 'u_test', name: 'Test Student', age: 20, income: 100000,
  category: 'OBC', state: 'Maharashtra', district: 'Pune',
  cohort: 'Student', registrations: ['college_enrolled'], createdAt: new Date(),
};

const smbBase: UserProfile = {
  id: 'u_smb', name: 'Test Vendor', age: 30, income: 100000,
  category: 'OBC', state: 'Delhi', district: 'New Delhi',
  cohort: 'SMB', registrations: ['street_vendor_certificate'], createdAt: new Date(),
};

// ─────────────────────────────────────────────────────────────────────────────
// Cross-scheme conflict tests
// ─────────────────────────────────────────────────────────────────────────────
describe('RuleEngine — cross-scheme conflict and edge-case tests', () => {

  // ── TC-1: NSP + PMSS conflict ──────────────────────────────────────────────
  test('TC-1: Student with active NSP → PMSS flagged with conflict reason containing "NSP"', () => {
    const profileWithNSP = { ...studentBase, registrations: ['college_enrolled', 'esm_certificate'] };
    // Simulate NSP already active → pass ['NSP'] as activeSchemeIds
    const result = engine.evaluate(profileWithNSP, PMSS, ['NSP']);
    expect(result.eligible).toBe(false);
    const reasonText = result.reasons.join(' ');
    expect(reasonText).toMatch(/NSP/);
  });

  test('TC-1b: Student with active PMSS → NSP flagged with conflict reason containing "PMSS"', () => {
    const result = engine.evaluate(studentBase, NSP, ['PMSS']);
    expect(result.eligible).toBe(false);
    expect(result.reasons.join(' ')).toMatch(/PMSS/);
  });

  // ── TC-2: SVANidhi + PMEGP — no conflict flags ────────────────────────────
  test('TC-2: SMB vendor eligible for both SVANidhi and PMEGP — no conflict', () => {
    const svan  = engine.evaluate(smbBase, SVANidhi, []);
    const pmegp = engine.evaluate(smbBase, PMEGP,    []);
    expect(svan.eligible).toBe(true);
    expect(pmegp.eligible).toBe(true);
    // No conflict reason in either result
    expect(svan.reasons.join(' ')).not.toMatch(/conflict/i);
    expect(pmegp.reasons.join(' ')).not.toMatch(/conflict/i);
  });

  // ── TC-3: Income exactly at NSP ceiling (250000) ──────────────────────────
  test('TC-3: Student income exactly at NSP ceiling (250000) → eligible, score = 75 (borderline deduction)', () => {
    const atCeiling = { ...studentBase, income: 250000 };
    const result    = engine.evaluate(atCeiling, NSP, []);
    // 250000/250000 = 100% → >= 80% → -25 → score = 75
    expect(result.eligible).toBe(true);
    expect(result.score).toBe(75);
  });

  // ── TC-4: Income 1 above ceiling (250001) → hard fail ────────────────────
  test('TC-4: Student income 250001 (1 above ceiling) → ineligible', () => {
    const above = { ...studentBase, income: 250001 };
    const result = engine.evaluate(above, NSP, []);
    expect(result.eligible).toBe(false);
    expect(result.score).toBe(0);
    expect(result.reasons[0]).toMatch(/250001/);
  });

  // ── TC-5: SMB missing street_vendor_certificate → SVANidhi hard fail ──────
  test('TC-5: SMB without street_vendor_certificate → SVANidhi ineligible, reasons non-empty', () => {
    const noVendorCert = { ...smbBase, registrations: [] };
    const result       = engine.evaluate(noVendorCert, SVANidhi, []);
    expect(result.eligible).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.reasons[0]).toMatch(/street_vendor_certificate/i);
  });
});
