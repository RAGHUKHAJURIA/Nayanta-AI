export const QueueNames = {
  PROFILE:       'profile',
  ELIGIBILITY:   'eligibility',
  DOCS:          'docs',
  DRAFTING:      'drafting',
  STATUS:        'status',
  CSR:           'csr',
  NOTIFICATIONS: 'notifications',
  GRIEVANCE:     'grievance',
} as const;

export type QueueNames = (typeof QueueNames)[keyof typeof QueueNames];
