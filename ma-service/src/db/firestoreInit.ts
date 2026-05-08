import * as admin from 'firebase-admin';
import * as path from 'path';
import * as fs from 'fs';
import { Scheme, UserProfile, Application } from '@/types';

// ─── Firebase Init ────────────────────────────────────────────────────────────
const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey,
    }),
  });
}

export const db = admin.firestore();

// ─── initializeCollections ───────────────────────────────────────────────────
export async function initializeCollections(): Promise<void> {
  // 1. Load and upsert schemes
  const schemesPath = path.join(__dirname, 'schemes.json');
  const schemes: Scheme[] = JSON.parse(fs.readFileSync(schemesPath, 'utf-8'));

  for (const scheme of schemes) {
    try {
      await db.collection('schemes').doc(scheme.id).set(scheme, { merge: true });
      console.log(`[Firestore] ✓ Upserted scheme: ${scheme.id}`);
    } catch (err) {
      console.error(`[Firestore] ✗ Failed to upsert scheme ${scheme.id}:`, err);
    }
  }

  // 2. Initialise empty collections with a sentinel document
  const emptyCollections = [
    'users',
    'applications',
    'csr_mandates',
    'csr_matches',
    'knowledge_graph',
    'audit_trail',
    'notifications',
  ];

  for (const col of emptyCollections) {
    try {
      await db.collection(col).doc('_init').set({
        _initialized: true,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log(`[Firestore] ✓ Initialised collection: ${col}`);
    } catch (err) {
      console.error(`[Firestore] ✗ Failed to initialise collection ${col}:`, err);
    }
  }

  // 3. Seed demo users
  const now = new Date();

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
    createdAt: now,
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
    createdAt: now,
  };

  for (const user of [priya, ramesh]) {
    try {
      await db.collection('users').doc(user.id).set(user, { merge: true });
      console.log(`[Firestore] ✓ Seeded user: ${user.name}`);
    } catch (err) {
      console.error(`[Firestore] ✗ Failed to seed user ${user.name}:`, err);
    }
  }

  // 4. Seed demo applications
  const priyaApp: Application = {
    id: 'app_priya_nsp_001',
    userId: priya.id,
    schemeId: 'NSP',
    state: 'SUBMITTED',
    documents: [],
    createdAt: now,
    updatedAt: now,
    history: [{ from: 'PENDING', to: 'SUBMITTED', timestamp: now }],
  };

  const rameshApp: Application = {
    id: 'app_ramesh_svanidhi_001',
    userId: ramesh.id,
    schemeId: 'SVANidhi',
    state: 'TRACKING',
    documents: [],
    createdAt: now,
    updatedAt: now,
    history: [
      { from: 'PENDING', to: 'SUBMITTED', timestamp: now },
      { from: 'SUBMITTED', to: 'TRACKING', timestamp: now },
    ],
  };

  for (const app of [priyaApp, rameshApp]) {
    try {
      await db.collection('applications').doc(app.id).set(app, { merge: true });
      console.log(`[Firestore] ✓ Seeded application: ${app.id}`);
    } catch (err) {
      console.error(`[Firestore] ✗ Failed to seed application ${app.id}:`, err);
    }
  }
}
