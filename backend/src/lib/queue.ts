import { query } from '../db/pool';
import { todayDhakaIso } from './date';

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

interface DoctorRow {
  id: string;
  full_name: string;
  specialty: string;
  room_no: string;
  branch_id: string;
  branch_name: string;
  avg_consult_min: number;
  emergency_message: string | null;
}

interface QueueApptRow {
  doctor_id: string;
  serial_no: number;
  status: string;
}

// Public TV queue board intentionally exposes zero patient PII (no names, phones, or MRNs).
export async function getPublicQueueSnapshot(
  branchId?: string,
  slotDate?: string
): Promise<PublicDoctorQueue[]> {
  const targetDate = slotDate ?? todayDhakaIso();

  const docParams: unknown[] = [];
  let docWhere = 'd.active = TRUE';
  if (branchId) {
    docParams.push(branchId);
    docWhere += ` AND d.branch_id = $${docParams.length}`;
  }

  const { rows: doctors } = await query<DoctorRow>(
    `SELECT d.id, u.full_name, d.specialty, d.room_no, d.branch_id,
            b.name AS branch_name, d.avg_consult_min, d.emergency_message
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       JOIN branches b ON b.id = d.branch_id
      WHERE ${docWhere}
      ORDER BY b.name, u.full_name`,
    docParams
  );

  if (doctors.length === 0) return [];

  const docIds = doctors.map((d) => d.id);
  const { rows: appts } = await query<QueueApptRow>(
    `SELECT a.doctor_id, a.serial_no, a.status
       FROM appointments a
       JOIN appointment_slots s ON s.id = a.slot_id
      WHERE a.doctor_id = ANY($1::uuid[])
        AND s.slot_date = $2::date
        AND a.status <> 'CANCELLED'
      ORDER BY a.serial_no ASC`,
    [docIds, targetDate]
  );

  const byDoctor = new Map<string, QueueApptRow[]>();
  for (const row of appts) {
    const list = byDoctor.get(row.doctor_id) ?? [];
    list.push(row);
    byDoctor.set(row.doctor_id, list);
  }

  return doctors.map((doc) => {
    const list = byDoctor.get(doc.id) ?? [];
    const inConsult = list.find((a) => a.status === 'IN_CONSULT');
    const waiting = list.filter((a) => a.status === 'WAITING');
    const booked = list.filter((a) => a.status === 'BOOKED' || a.status === 'DELAYED');
    const completed = list.filter((a) => a.status === 'COMPLETED');
    const aheadList = [...waiting, ...booked];
    const next = waiting[0] ?? booked[0] ?? null;

    const upcomingSerials = aheadList.slice(0, 5).map((item, idx) => ({
      serialNo: item.serial_no,
      status: item.status,
      etaMin: (idx + (inConsult ? 1 : 0)) * doc.avg_consult_min,
    }));

    return {
      doctorId: doc.id,
      doctorName: doc.full_name,
      specialty: doc.specialty,
      roomNo: doc.room_no,
      branchId: doc.branch_id,
      branchName: doc.branch_name,
      avgConsultMin: doc.avg_consult_min,
      emergencyMessage: doc.emergency_message,
      nowServingSerial: inConsult?.serial_no ?? null,
      nextSerial: next?.serial_no ?? null,
      waitingCount: waiting.length,
      bookedCount: booked.length,
      completedCount: completed.length,
      estimatedWaitMin: aheadList.length * doc.avg_consult_min,
      upcomingSerials,
    };
  });
}
