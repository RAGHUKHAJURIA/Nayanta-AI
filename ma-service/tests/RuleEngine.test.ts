import { RuleEngine } from '../src/rules/RuleEngine';
import { UserProfile, Scheme } from '../src/types';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const rawSchemes: Scheme[] = require('../src/db/schemes.json');

const engine = new RuleEngine();

const nsp     = rawSchemes.find(s => s.id === 'NSP')!;
const pmss    = rawSchemes.find(s => s.id === 'PMSS')!;
const svanidhi = rawSchemes.find(s => s.id === 'SVANidhi')!;
const pmegp   = rawSchemes.find(s => s.id === 'PMEGP')!;

// ─── Base profiles ────────────────────────────────────────────────────────────

const priya: UserProfile = {
  id: 'user_priya_001',
  name: 'Priya Sharma',
  age: 20,
  income: 180000,
  category: 'OBC',
  state: 'Maharashtra',
  district: 'Pune',
  cohort: 'Student',
  registrations: ['college_enrolled'],
  createdAt: new Date(),
};

const ramesh: UserProfile = {
  id: 'user_ramesh_001',
  name: 'Ramesh Traders',
  age: 35,
  income: 150000,
  category: 'General',
  state: 'Delhi',
  district: 'New Delhi',
  cohort: 'SMB',
  registrations: ['street_vendor_certificate'],
  createdAt: new Date(),
};

// ─── Test suite ───────────────────────────────────────────────────────────────

describe('RuleEngine', () => {
  // 1. Priya → NSP eligible
  test('TC-01: Student OBC income 180k with college_enrolled → NSP eligible', () => {
    const result = engine.evaluate(priya, nsp);
    expect(result.eligible).toBe(true);
    expect(result.schemeId).toBe('NSP');
    expect(result.score).toBe(100);
    expect(result.requiresGeminiEvaluation).toBe(false);
  });

  // 2. Priya → PMSS ineligible (no ESM certificate)
  test('TC-02: Student without esm_certificate → PMSS ineligible', () => {
    const result = engine.evaluate(priya, pmss);
    expect(result.eligible).toBe(false);
    expect(result.score).toBe(0);
    expect(result.reasons.some(r => r.includes('esm_certificate'))).toBe(true);
  });

  // 3. Ramesh → SVANidhi eligible
  test('TC-03: SMB vendor with street_vendor_certificate, income 150k → SVANidhi eligible', () => {
    const result = engine.evaluate(ramesh, svanidhi);
    expect(result.eligible).toBe(true);
    expect(result.schemeId).toBe('SVANidhi');
    expect(result.score).toBe(100);
    expect(result.requiresGeminiEvaluation).toBe(false);
  });

  // 4. High income student → NSP ineligible
  test('TC-04: Student with income 300k → NSP ineligible (exceeds ₹2.5L ceiling)', () => {
    const highIncomeStudent: UserProfile = { ...priya, income: 300000 };
    const result = engine.evaluate(highIncomeStudent, nsp);
    expect(result.eligible).toBe(false);
    expect(result.score).toBe(0);
    expect(result.reasons.some(r => r.includes('300000'))).toBe(true);
  });

  // 5. Wrong cohort (SMB applying for NSP)
  test('TC-05: SMB cohort applying for NSP (Student scheme) → ineligible', () => {
    const result = engine.evaluate(ramesh, nsp);
    expect(result.eligible).toBe(false);
    expect(result.score).toBe(0);
    expect(result.reasons.some(r => r.toLowerCase().includes('cohort'))).toBe(true);
  });

  // 6. Age out of range (age 16 for NSP)
  test('TC-06: Student aged 16 → NSP ineligible (minimum age 18)', () => {
    const underageStudent: UserProfile = {
      ...priya,
      age: 16,
    };
    const result = engine.evaluate(underageStudent, nsp);
    expect(result.eligible).toBe(false);
    expect(result.score).toBe(0);
    expect(result.reasons.some(r => r.includes('16'))).toBe(true);
  });

  // 7. Borderline income → requiresGeminiEvaluation
  test('TC-07: Student with income 220k (88% of NSP ceiling) → eligible but flagged for Gemini', () => {
    const borderlineStudent: UserProfile = { ...priya, income: 220000 };
    const result = engine.evaluate(borderlineStudent, nsp);
    expect(result.eligible).toBe(true);
    expect(result.score).toBe(75);
    expect(result.requiresGeminiEvaluation).toBe(true);
  });

  // 8. PMEGP eligible (SMB, age 25, income 400k)
  test('TC-08: SMB aged 25, income 400k → PMEGP eligible', () => {
    const smbApplicant: UserProfile = {
      id: 'user_smbtest_001',
      name: 'Arjun Enterprises',
      age: 25,
      income: 400000,
      category: 'General',
      state: 'Karnataka',
      district: 'Bengaluru',
      cohort: 'SMB',
      registrations: [],
      createdAt: new Date(),
    };
    const result = engine.evaluate(smbApplicant, pmegp);
    expect(result.eligible).toBe(true);
    expect(result.schemeId).toBe('PMEGP');
  });

  // 9. Conflict: user with active PMSS tries to apply for NSP
  test('TC-09: Student already holding PMSS → NSP ineligible due to conflict flag', () => {
    const result = engine.evaluate(
      { ...priya, registrations: ['college_enrolled', 'esm_certificate'] },
      nsp,
      ['PMSS'], // active scheme IDs
    );
    expect(result.eligible).toBe(false);
    expect(result.score).toBe(0);
    expect(result.reasons.some(r => r.includes('PMSS'))).toBe(true);
  });

  // 10. NGO cohort against all 4 schemes → all ineligible
  test('TC-10: NGO cohort → ineligible for all 4 schemes (no NGO schemes available)', () => {
    const ngoUser: UserProfile = {
      id: 'user_ngo_001',
      name: 'HopeNGO Foundation',
      age: 30,
      income: 100000,
      category: 'General',
      state: 'Rajasthan',
      district: 'Jaipur',
      cohort: 'NGO',
      registrations: ['college_enrolled', 'street_vendor_certificate', 'esm_certificate'],
      createdAt: new Date(),
    };

    const results = [nsp, pmss, svanidhi, pmegp].map(scheme =>
      engine.evaluate(ngoUser, scheme),
    );

    results.forEach(r => {
      expect(r.eligible).toBe(false);
      expect(r.reasons.some(reason => reason.toLowerCase().includes('cohort'))).toBe(true);
    });
  });
});
