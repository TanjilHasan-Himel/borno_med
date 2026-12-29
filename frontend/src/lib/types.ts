export type UserRole =
  | 'PATIENT'
  | 'RECEPTIONIST'
  | 'DOCTOR'
  | 'LAB_TECH'
  | 'PATHOLOGIST'
  | 'ADMIN';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  branchId: string | null;
  patientId: string | null;
  mrn?: string | null;
  doctorId: string | null;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  active_doctors?: number;
  open_slots_today?: number;
}

export interface Doctor {
  id: string;
  full_name: string;
  specialty: string;
  qualifications?: string;
  bio?: string | null;
  room_no: string;
  consultation_fee_bdt: number;
  avg_consult_min: number;
  emergency_message: string | null;
  branch_id: string;
  branch_name: string;
  branch_code?: string;
  branch_address?: string;
  branch_phone?: string;
}

export interface Slot {
  id: string;
  doctor_id: string;
  branch_id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  serial_no: number;
  status: 'OPEN' | 'BOOKED' | 'DELAYED' | 'CANCELLED';
  delay_minutes: number;
  version: number;
  doctor_name?: string;
  consultation_fee_bdt?: number;
  room_no?: string;
}

export interface PublicDoctorQueue {
  doctorId: string;
  doctorName: string;
  specialty: string;
  roomNo: string;
  branchId: string;
  branchName: string;
  avgConsultMin: number;
  emergencyMessage: string | null;
  nowServingSerial: number | null;
  nextSerial: number | null;
  waitingCount: number;
  bookedCount: number;
  completedCount: number;
  estimatedWaitMin: number;
  upcomingSerials: Array<{ serialNo: number; status: string; etaMin: number }>;
}

export interface Patient {
  id: string;
  mrn: string;
  full_name: string;
  phone: string;
  age_years?: number | null;
  gender: string | null;
  blood_group: string | null;
  last_bp?: string | null;
  last_pulse_bpm?: number | null;
  last_weight_kg?: number | null;
  allergies?: string | null;
  home_branch_id: string | null;
  home_branch_name?: string | null;
  created_at: string;
}

export interface Appointment {
  id: string;
  slot_id: string;
  patient_id: string;
  doctor_id: string;
  branch_id: string;
  serial_no: number;
  status: string;
  reason: string | null;
  notes: string | null;
  rx_advice?: string | null;
  visit_type?: 'NEW' | 'FOLLOW_UP';
  bp_reading?: string | null;
  pulse_bpm?: number | null;
  weight_kg?: number | null;
  temp_f?: number | null;
  version: number;
  slot_date: string;
  start_time: string;
  delay_minutes: number;
  patient_name: string;
  patient_mrn: string;
  patient_phone?: string;
  patient_age?: number | null;
  patient_gender?: string | null;
  patient_blood_group?: string | null;
  patient_allergies?: string | null;
  doctor_name: string;
  specialty: string;
  room_no: string;
  avg_consult_min: number;
  emergency_message: string | null;
  branch_name: string;
  branch_code?: string;
  branch_address?: string;
  branch_phone?: string;
  invoice_id: string | null;
  invoice_no: string | null;
  invoice_status: string | null;
  patients_ahead: number;
  now_serving_serial: number | null;
  eta_min: number;
}

export interface LabTest {
  id: string;
  code: string;
  name: string;
  department: string;
  room_label?: string;
  price_bdt: number;
  unit: string | null;
  reference_range: string | null;
}

export interface LabOrder {
  id: string;
  order_no: string;
  patient_id: string;
  branch_id: string;
  status: 'ORDERED' | 'SAMPLE_COLLECTED' | 'PROCESSING' | 'PENDING_REVIEW' | 'APPROVED' | 'CANCELLED';
  sample_code: string | null;
  result_value: string | null;
  result_summary: string | null;
  last_edited_by: string | null;
  reviewed_by: string | null;
  approved_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  test_code: string;
  test_name: string;
  department: string;
  room_label?: string;
  unit: string | null;
  reference_range: string | null;
  price_bdt: number;
  patient_name: string;
  patient_mrn: string;
  patient_age?: number | null;
  patient_gender?: string | null;
  branch_name: string;
  branch_address?: string;
  branch_phone?: string;
  last_edited_by_name: string | null;
  reviewed_by_name: string | null;
}

export interface Invoice {
  id: string;
  invoice_no: string;
  patient_id: string;
  branch_id: string;
  description: string;
  subtotal_bdt: number;
  discount_bdt: number;
  discount_reason: string | null;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED';
  version: number;
  created_at: string;
  patient_name?: string;
  patient_mrn?: string;
  branch_name: string;
  paid_bdt: number;
  refunded_bdt: number;
  net_total_bdt: number;
  net_paid_bdt: number;
  due_bdt: number;
}

export interface PaymentTx {
  id: string;
  type: 'PAYMENT' | 'REFUND';
  amount_bdt: number;
  method: string;
  reference: string | null;
  note: string | null;
  created_at: string;
  recorded_by_name: string;
}

export interface NotificationRow {
  id: string;
  channel: string;
  event_type: string;
  title: string;
  body: string;
  status: string;
  attempts?: number;
  created_at: string;
  sent_at: string | null;
  patient_name?: string;
  patient_mrn?: string;
}

export interface AuditLog {
  id: string;
  actor_role: string;
  actor_name: string | null;
  branch_name: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  reason: string | null;
  before_json: Record<string, unknown> | null;
  after_json: Record<string, unknown> | null;
  geo_country?: string | null;
  geo_region?: string | null;
  geo_city?: string | null;
  ip_hash_short?: string | null;
  created_at: string;
}

export interface BranchAnalytics {
  id: string;
  code: string;
  name: string;
  appointments_today: number;
  completed_today: number;
  lab_pending: number;
  lab_approved: number;
  avg_lab_turnaround_min: number;
  net_collected_bdt: number;
  total_due_bdt: number;
}
