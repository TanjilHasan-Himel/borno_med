export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'BD Diagnostic Center API',
    version: '1.0.0',
    description:
      'Multi-branch healthcare & diagnostic API with double-booking prevention, live SSE queue updates, lab workflow optimistic locking, append-only billing ledger, and immutable audit logging.',
  },
  servers: [{ url: '/', description: 'Current server' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'cb_token' },
    },
  },
  security: [{ cookieAuth: [] }, { bearerAuth: [] }],
  paths: {
    '/api/health': {
      get: {
        summary: 'Health check with DB ping',
        security: [],
        responses: { '200': { description: 'Healthy' }, '503': { description: 'DB unavailable' } },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Sign in and receive HttpOnly session cookie + JWT',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'patient@haspataltech.demo' },
                  password: { type: 'string', example: 'Demo@1234' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Authenticated' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/api/auth/register': {
      post: {
        summary: 'Register a new patient portal account (creates or links global MRN)',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['fullName', 'email', 'password', 'phone'],
                properties: {
                  fullName: { type: 'string', minLength: 2, maxLength: 120 },
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8, maxLength: 100 },
                  phone: { type: 'string', minLength: 10, maxLength: 20 },
                  ageYears: { type: 'integer', minimum: 0, maximum: 130 },
                  gender: { type: 'string', enum: ['MALE', 'FEMALE', 'OTHER'] },
                  bloodGroup: { type: 'string', enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
                  allergies: { type: 'string', maxLength: 250 },
                  homeBranchId: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Registered' }, '409': { description: 'Email or phone already exists' } },
      },
    },
    '/api/auth/me': {
      get: { summary: 'Current signed-in user', responses: { '200': { description: 'User profile' } } },
    },
    '/api/auth/logout': {
      post: { summary: 'Clear session cookie', responses: { '200': { description: 'Signed out' } } },
    },
    '/api/branches': {
      get: { summary: 'List active diagnostic branches', security: [], responses: { '200': { description: 'Branches' } } },
    },
    '/api/doctors': {
      get: { summary: 'List active doctors (filter by branchId)', security: [], responses: { '200': { description: 'Doctors' } } },
      post: { summary: 'Onboard new doctor + initial slots (Admin only)', responses: { '201': { description: 'Doctor created with shareable profilePath' } } },
    },
    '/api/doctors/{id}': {
      get: {
        summary: 'Public shareable doctor profile and open slots',
        security: [],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Doctor profile' } },
      },
    },
    '/api/slots': {
      get: {
        summary: 'List appointment slots by doctorId and date',
        security: [],
        parameters: [
          { name: 'doctorId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'date', in: 'query', schema: { type: 'string', example: '2026-12-29' } },
        ],
        responses: { '200': { description: 'Slots list' } },
      },
    },
    '/api/queue/public': {
      get: {
        summary: 'Public waiting-room queue snapshot (no patient PII)',
        security: [],
        parameters: [
          { name: 'branchId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'date', in: 'query', schema: { type: 'string', format: 'date', example: '2026-12-29' } },
        ],
        responses: { '200': { description: 'Live queue snapshot' } },
      },
    },
    '/api/events/queue': {
      get: {
        summary: 'SSE stream for live public waiting-room queue updates',
        security: [],
        parameters: [
          { name: 'branchId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'date', in: 'query', schema: { type: 'string', format: 'date', example: '2026-12-29' } },
        ],
        responses: { '200': { description: 'text/event-stream' } },
      },
    },
    '/api/events/patient': {
      get: {
        summary: 'SSE stream for authenticated patient alerts and serial updates',
        responses: { '200': { description: 'text/event-stream' } },
      },
    },
    '/api/patients': {
      get: { summary: 'Cross-branch search by phone, MRN, or name (staff)', responses: { '200': { description: 'Patients' } } },
      post: {
        summary: 'Create global patient record (409 on duplicate phone)',
        responses: { '201': { description: 'Created' }, '409': { description: 'Already registered' } },
      },
    },
    '/api/patients/{id}/summary': {
      get: {
        summary: 'Unified cross-branch summary (IDOR protected)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Patient summary' }, '403': { description: 'Forbidden' } },
      },
    },
    '/api/appointments': {
      get: { summary: 'List role-scoped appointments with live ahead count & ETA', responses: { '200': { description: 'Appointments' } } },
      post: {
        summary: 'Atomic booking (FOR UPDATE + partial unique index) with auto invoice',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['slotId'],
                properties: {
                  slotId: { type: 'string', format: 'uuid' },
                  patientId: { type: 'string', format: 'uuid' },
                  reason: { type: 'string', maxLength: 300 },
                  visitType: { type: 'string', enum: ['NEW', 'FOLLOW_UP'] },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Booked' }, '409': { description: 'Slot already booked' } },
      },
    },
    '/api/appointments/{id}/vitals': {
      patch: {
        summary: 'Record or update appointment vitals and latest patient vitals',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  bpReading: { type: 'string', maxLength: 16 },
                  pulseBpm: { type: 'integer', minimum: 25, maximum: 260 },
                  weightKg: { type: 'number', minimum: 0.5, maximum: 400 },
                  tempF: { type: 'number', minimum: 90, maximum: 112 },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Vitals updated' }, '403': { description: 'Forbidden' }, '404': { description: 'Not found' } },
      },
    },
    '/api/appointments/{id}/status': {
      patch: {
        summary: 'Advance queue status (WAITING, IN_CONSULT, COMPLETED, SKIPPED, CANCELLED)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['WAITING', 'IN_CONSULT', 'COMPLETED', 'SKIPPED', 'CANCELLED'] },
                  notes: { type: 'string', maxLength: 500 },
                  reason: { type: 'string', maxLength: 300 },
                  expectedVersion: { type: 'integer', minimum: 1 },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Updated' }, '409': { description: 'Version conflict or doctor busy' } },
      },
    },
    '/api/doctors/{id}/emergency-shift': {
      post: {
        summary: 'Atomically delay or cancel doctor day schedule and notify affected patients',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Shifted & notified' } },
      },
    },
    '/api/lab-tests': {
      get: { summary: 'List diagnostic lab test catalog', security: [], responses: { '200': { description: 'Tests' } } },
    },
    '/api/lab-orders': {
      get: { summary: 'List lab orders (draft values hidden from patients)', responses: { '200': { description: 'Orders' } } },
      post: {
        summary: 'Create one or multiple lab orders + invoices atomically',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['patientId'],
                properties: {
                  patientId: { type: 'string', format: 'uuid' },
                  testId: { type: 'string', format: 'uuid' },
                  testIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
                  branchId: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/lab-orders/{id}': {
      patch: {
        summary: 'Update lab sample/result with optimistic locking (version required)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['version'],
                properties: {
                  version: { type: 'integer', minimum: 1 },
                  status: { type: 'string', enum: ['SAMPLE_COLLECTED', 'PROCESSING', 'PENDING_REVIEW', 'CANCELLED'] },
                  sampleCode: { type: 'string', minLength: 3, maxLength: 40 },
                  resultValue: { type: 'string', maxLength: 200 },
                  resultSummary: { type: 'string', maxLength: 1000 },
                  reason: { type: 'string', maxLength: 300 },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Updated' }, '409': { description: 'Optimistic lock conflict' } },
      },
    },
    '/api/lab-orders/batch-approve': {
      post: {
        summary: 'Pathologist batch approval for multiple PENDING_REVIEW reports',
        responses: { '200': { description: 'Batch approved' }, '403': { description: 'Forbidden / self-approval' } },
      },
    },
    '/api/lab-orders/{id}/approve': {
      post: {
        summary: 'Pathologist-only report approval (blocks self-approval, triggers patient alert)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['version'],
                properties: {
                  version: { type: 'integer', minimum: 1 },
                  resultSummary: { type: 'string', maxLength: 1000 },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Approved' }, '403': { description: 'Forbidden / self-approval' }, '409': { description: 'Version conflict' } },
      },
    },
    '/api/invoices': {
      get: { summary: 'List invoices with ledger-computed due balance', responses: { '200': { description: 'Invoices' } } },
    },
    '/api/invoices/{id}': {
      get: {
        summary: 'Invoice details with append-only payment transactions',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Invoice ledger' } },
      },
    },
    '/api/invoices/{id}/discount': {
      patch: {
        summary: 'Apply capped discount with required reason',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['discountBdt', 'reason'],
                properties: {
                  discountBdt: { type: 'integer', minimum: 0, maximum: 1000000 },
                  reason: { type: 'string', minLength: 4, maxLength: 300 },
                  expectedVersion: { type: 'integer', minimum: 1 },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Discount applied' }, '403': { description: 'Limit exceeded' } },
      },
    },
    '/api/invoices/{id}/payments': {
      post: {
        summary: 'Record partial or full payment (overpayment rejected)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['amountBdt'],
                properties: {
                  amountBdt: { type: 'integer', minimum: 1, maximum: 1000000 },
                  method: { type: 'string', enum: ['CASH', 'BKASH', 'CARD', 'BANK'], default: 'CASH' },
                  reference: { type: 'string', maxLength: 100 },
                  note: { type: 'string', maxLength: 300 },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Recorded' }, '400': { description: 'Overpayment' } },
      },
    },
    '/api/invoices/{id}/refunds': {
      post: {
        summary: 'Record refund against net paid balance',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['amountBdt', 'note'],
                properties: {
                  amountBdt: { type: 'integer', minimum: 1, maximum: 1000000 },
                  method: { type: 'string', enum: ['CASH', 'BKASH', 'CARD', 'BANK'], default: 'CASH' },
                  note: { type: 'string', minLength: 4, maxLength: 300 },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Refunded' }, '400': { description: 'Exceeds paid' } },
      },
    },
    '/api/analytics/summary': {
      get: { summary: 'Branch-wise daily ops & finance KPIs', responses: { '200': { description: 'Summary' } } },
    },
    '/api/audit-logs': {
      get: { summary: 'Immutable audit trail (Receptionist branch-scoped, Admin global)', responses: { '200': { description: 'Logs' } } },
    },
    '/api/audit-logs/me': {
      get: { summary: 'Actor-isolated audit trail for the signed-in user', responses: { '200': { description: 'Own logs' } } },
    },
    '/api/staff': {
      get: { summary: 'List all staff & doctor identities with audit counts (Admin only)', responses: { '200': { description: 'Staff directory' } } },
      post: { summary: 'Onboard staff account (Admin only)', responses: { '201': { description: 'Staff created' } } },
    },
    '/api/notifications': {
      get: { summary: 'Patient alerts or staff delivery outbox', responses: { '200': { description: 'Notifications' } } },
    },
    '/api/notifications/process': {
      post: { summary: 'Process queued simulated SMS/email notifications (SKIP LOCKED)', responses: { '200': { description: 'Processed count' } } },
    },
  },
};
