import { db } from '@/db/firestoreInit';
import { UserProfile } from '@/types';

interface KnowledgeRecord {
  id:                 string;
  schemeId:           string;
  cohort:             string;
  incomeRange:        { min: number; max: number };
  category:           string;
  state:              string;
  approved:           boolean;
  approvalProbability:number;
  profileSnapshot:    object;
  createdAt:          number;
}

const SEED_RECORDS: Omit<KnowledgeRecord, 'createdAt'>[] = [
  // ── NSP (Student) ─────────────────────────────────────────────────
  { id: 'kg_nsp_01', schemeId: 'NSP', cohort: 'Student', incomeRange: { min: 0,      max: 200000 }, category: 'OBC',     state: 'Maharashtra', approved: true,  approvalProbability: 0.92, profileSnapshot: { age: 20, income: 180000, registrations: ['college_enrolled'] } },
  { id: 'kg_nsp_02', schemeId: 'NSP', cohort: 'Student', incomeRange: { min: 0,      max: 200000 }, category: 'SC',      state: 'Bihar',       approved: true,  approvalProbability: 0.95, profileSnapshot: { age: 19, income: 150000, registrations: ['college_enrolled'] } },
  { id: 'kg_nsp_03', schemeId: 'NSP', cohort: 'Student', incomeRange: { min: 200001, max: 250000 }, category: 'General', state: 'UP',          approved: false, approvalProbability: 0.35, profileSnapshot: { age: 22, income: 240000, registrations: ['college_enrolled'] } },
  { id: 'kg_nsp_04', schemeId: 'NSP', cohort: 'Student', incomeRange: { min: 100001, max: 200000 }, category: 'ST',      state: 'MP',          approved: true,  approvalProbability: 0.88, profileSnapshot: { age: 21, income: 170000, registrations: ['college_enrolled'] } },
  { id: 'kg_nsp_05', schemeId: 'NSP', cohort: 'Student', incomeRange: { min: 200001, max: 250000 }, category: 'OBC',     state: 'Rajasthan',   approved: true,  approvalProbability: 0.61, profileSnapshot: { age: 23, income: 220000, registrations: ['college_enrolled'] } },

  // ── PMSS (Student + ex-serviceman) ───────────────────────────────
  { id: 'kg_pmss_01', schemeId: 'PMSS', cohort: 'Student', incomeRange: { min: 0,      max: 400000 }, category: 'General', state: 'Punjab',    approved: true,  approvalProbability: 0.90, profileSnapshot: { age: 20, income: 350000, registrations: ['esm_certificate', 'college_enrolled'] } },
  { id: 'kg_pmss_02', schemeId: 'PMSS', cohort: 'Student', incomeRange: { min: 400001, max: 600000 }, category: 'General', state: 'Haryana',   approved: false, approvalProbability: 0.40, profileSnapshot: { age: 24, income: 580000, registrations: ['esm_certificate', 'college_enrolled'] } },
  { id: 'kg_pmss_03', schemeId: 'PMSS', cohort: 'Student', incomeRange: { min: 0,      max: 400000 }, category: 'OBC',     state: 'Gujarat',   approved: true,  approvalProbability: 0.85, profileSnapshot: { age: 19, income: 200000, registrations: ['esm_certificate', 'college_enrolled'] } },
  { id: 'kg_pmss_04', schemeId: 'PMSS', cohort: 'Student', incomeRange: { min: 400001, max: 600000 }, category: 'SC',      state: 'TN',        approved: true,  approvalProbability: 0.72, profileSnapshot: { age: 22, income: 450000, registrations: ['esm_certificate', 'college_enrolled'] } },
  { id: 'kg_pmss_05', schemeId: 'PMSS', cohort: 'Student', incomeRange: { min: 0,      max: 400000 }, category: 'ST',      state: 'Odisha',    approved: true,  approvalProbability: 0.93, profileSnapshot: { age: 21, income: 180000, registrations: ['esm_certificate', 'college_enrolled'] } },

  // ── SVANidhi (SMB) ────────────────────────────────────────────────
  { id: 'kg_svan_01', schemeId: 'SVANidhi', cohort: 'SMB', incomeRange: { min: 0,      max: 150000 }, category: 'OBC',     state: 'Maharashtra', approved: true,  approvalProbability: 0.91, profileSnapshot: { age: 35, income: 120000, registrations: ['street_vendor_certificate'] } },
  { id: 'kg_svan_02', schemeId: 'SVANidhi', cohort: 'SMB', incomeRange: { min: 150001, max: 300000 }, category: 'General', state: 'Delhi',       approved: false, approvalProbability: 0.38, profileSnapshot: { age: 40, income: 280000, registrations: ['street_vendor_certificate'] } },
  { id: 'kg_svan_03', schemeId: 'SVANidhi', cohort: 'SMB', incomeRange: { min: 0,      max: 150000 }, category: 'SC',      state: 'UP',          approved: true,  approvalProbability: 0.87, profileSnapshot: { age: 28, income: 80000,  registrations: ['street_vendor_certificate'] } },
  { id: 'kg_svan_04', schemeId: 'SVANidhi', cohort: 'SMB', incomeRange: { min: 150001, max: 300000 }, category: 'OBC',     state: 'Gujarat',     approved: true,  approvalProbability: 0.65, profileSnapshot: { age: 32, income: 200000, registrations: ['street_vendor_certificate'] } },
  { id: 'kg_svan_05', schemeId: 'SVANidhi', cohort: 'SMB', incomeRange: { min: 0,      max: 150000 }, category: 'ST',      state: 'MP',          approved: true,  approvalProbability: 0.89, profileSnapshot: { age: 29, income: 100000, registrations: ['street_vendor_certificate'] } },

  // ── PMEGP (SMB) ──────────────────────────────────────────────────
  { id: 'kg_pmgp_01', schemeId: 'PMEGP', cohort: 'SMB', incomeRange: { min: 200001, max: 500000 }, category: 'OBC',     state: 'Maharashtra', approved: true,  approvalProbability: 0.78, profileSnapshot: { age: 30, income: 400000, registrations: ['udyam_registered'] } },
  { id: 'kg_pmgp_02', schemeId: 'PMEGP', cohort: 'SMB', incomeRange: { min: 200001, max: 500000 }, category: 'General', state: 'Karnataka',   approved: false, approvalProbability: 0.42, profileSnapshot: { age: 35, income: 480000, registrations: ['udyam_registered'] } },
  { id: 'kg_pmgp_03', schemeId: 'PMEGP', cohort: 'SMB', incomeRange: { min: 0,      max: 200000 }, category: 'SC',      state: 'Bihar',       approved: true,  approvalProbability: 0.84, profileSnapshot: { age: 28, income: 150000, registrations: ['udyam_registered'] } },
  { id: 'kg_pmgp_04', schemeId: 'PMEGP', cohort: 'SMB', incomeRange: { min: 500001, max: 900000 }, category: 'General', state: 'TN',          approved: false, approvalProbability: 0.22, profileSnapshot: { age: 45, income: 700000, registrations: ['udyam_registered'] } },
  { id: 'kg_pmgp_05', schemeId: 'PMEGP', cohort: 'SMB', incomeRange: { min: 200001, max: 500000 }, category: 'ST',      state: 'Jharkhand',   approved: true,  approvalProbability: 0.81, profileSnapshot: { age: 33, income: 300000, registrations: ['udyam_registered'] } },
];

export class KnowledgeGraphSeeder {
  async seed(): Promise<void> {
    const batch = db.batch();
    const now   = Date.now();
    for (const record of SEED_RECORDS) {
      const ref = db.collection('knowledge_graph').doc(record.id);
      batch.set(ref, { ...record, createdAt: now }, { merge: true });
    }
    await batch.commit();
    console.log(`[KnowledgeGraph] Seeded ${SEED_RECORDS.length} records`);
  }

  async getSuccessProbability(schemeId: string, profile: UserProfile): Promise<number> {
    const snap = await db
      .collection('knowledge_graph')
      .where('schemeId', '==', schemeId)
      .get();

    if (snap.empty) return 0.5;

    const tolerance = 50000;
    const matching  = snap.docs
      .map(d => d.data() as KnowledgeRecord)
      .filter(
        r =>
          profile.income >= r.incomeRange.min - tolerance &&
          profile.income <= r.incomeRange.max + tolerance,
      );

    if (matching.length === 0) return 0.5;

    const avg =
      matching.reduce((sum, r) => sum + r.approvalProbability, 0) / matching.length;
    return Math.round(avg * 100) / 100;
  }
}

export const knowledgeGraphSeeder = new KnowledgeGraphSeeder();
