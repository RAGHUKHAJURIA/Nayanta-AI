type DocumentType =
  | 'aadhaar'
  | 'pan'
  | 'income_certificate'
  | 'caste_certificate'
  | 'education_certificate';

const MOCK_FIELDS: Record<DocumentType, Record<string, string>> = {
  aadhaar: {
    aadhaarNumber: '1234 5678 9012',
    name:          'Demo User',
    dob:           '01/01/1995',
    gender:        'Male',
    address:       'Demo Address, Demo City - 000001',
  },
  pan: {
    panNumber:  'ABCDE1234F',
    name:       'Demo User',
    fatherName: 'Demo Father',
    dob:        '01/01/1995',
  },
  income_certificate: {
    certificateNumber: 'INC-2024-00001',
    annualIncome:      '180000',
    issuedFor:         'Demo User',
    financialYear:     '2023-24',
  },
  caste_certificate: {
    certificateNumber: 'CC-2024-00001',
    category:          'OBC',
    issuedFor:         'Demo User',
    state:             'Maharashtra',
  },
  education_certificate: {
    certificateNumber: 'EDU-2024-00001',
    qualification:     '10th Pass',
    institution:       'Demo School',
    yearOfPassing:     '2015',
  },
};

const MOCK_ISSUERS: Record<DocumentType, string> = {
  aadhaar:              'UIDAI',
  pan:                  'Income Tax Department',
  income_certificate:   'Revenue Department',
  caste_certificate:    'Revenue Department',
  education_certificate:'Board of Education',
};

export class DigiLockerService {
  async pullDocument(
    userId: string,
    documentType: DocumentType,
  ): Promise<{ success: boolean; documentUrl: string; metadata: Record<string, string> }> {
    console.log(`[DigiLocker] DEMO MODE — returning mock data for ${documentType} (userId: ${userId})`);

    const bucket = process.env.GCS_BUCKET_NAME ?? 'demo-bucket';
    const now    = new Date().toISOString();

    return {
      success:     true,
      documentUrl: `https://storage.googleapis.com/${bucket}/digilocker/${userId}/${documentType}_${Date.now()}.pdf`,
      metadata: {
        issuedBy:       MOCK_ISSUERS[documentType],
        issuedDate:     '2024-01-15',
        documentNumber: `DEMO-${documentType.toUpperCase()}-${Math.floor(Math.random() * 100000)}`,
        verifiedAt:     now,
      },
    };
  }

  async verifyDocument(
    documentUrl: string,
    documentType: string,
  ): Promise<{ valid: boolean; confidence: number; extractedFields: Record<string, string> }> {
    console.log(`[DigiLocker] DEMO MODE — returning mock data for verification of ${documentType}`);

    const fields = MOCK_FIELDS[(documentType as DocumentType)] ?? { note: 'Demo document' };
    return {
      valid:           true,
      confidence:      0.95,
      extractedFields: fields,
    };
  }

  async getAvailableDocuments(userId: string): Promise<string[]> {
    console.log(`[DigiLocker] DEMO MODE — returning mock data for available documents (userId: ${userId})`);
    return [
      'aadhaar',
      'pan',
      'income_certificate',
      'caste_certificate',
      'education_certificate',
    ];
  }
}

export const digiLockerService = new DigiLockerService();
