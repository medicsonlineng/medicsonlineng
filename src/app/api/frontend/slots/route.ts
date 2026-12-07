import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { DoctorServiceMapping, DoctorClinicMapping, Doctor } from "@/models";
import { generateAvailableTimeSlots } from "@/lib/pricing";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const clinicId = Number(body.clinic_id || 0);
    const serviceId = body.service_id ? Number(body.service_id) : null;
    const appointmentDate = String(body.appointment_date || new Date().toISOString().slice(0, 10));
    let doctorId = Number(body.doctor_id || 0);

    if (!clinicId) {
      return NextResponse.json({ status: false, rawSlots: [], formattedSlots: [], message: "clinic_id is required" });
    }

    // If doctor_id not specified (e.g., Hero Quick Booking bar), pick first active doctor mapped to clinic+service
    if (!doctorId) {
      if (serviceId) {
        const dsm = await DoctorServiceMapping.findOne({ clinic_id: clinicId, service_id: serviceId }).lean<{ doctor_id?: number }>();
        if (dsm?.doctor_id) doctorId = Number(dsm.doctor_id);
      }
      if (!doctorId) {
        const dcm = await DoctorClinicMapping.findOne({ clinic_id: clinicId }).lean<{ doctor_id?: number }>();
        if (dcm?.doctor_id) doctorId = Number(dcm.doctor_id);
      }
      if (!doctorId) {
        const anyDoc = await Doctor.findOne({ status: 1, deleted_at: null }).lean<{ doctor_id?: number }>();
        if (anyDoc?.doctor_id) doctorId = Number(anyDoc.doctor_id);
      }
    }

    if (!doctorId) {
      return NextResponse.json({ status: true, rawSlots: [], formattedSlots: [], doctor_id: null });
    }

    const slots = await generateAvailableTimeSlots({
      appointmentDate,
      clinicId,
      doctorId,
      serviceId,
    });

    return NextResponse.json({
      status: true,
      doctor_id: doctorId,
      rawSlots: slots.rawSlots,
      formattedSlots: slots.formattedSlots,
      data: { availableSlot: slots.formattedSlots },
    });
  } catch (err) {
    console.error("[Frontend Slots]", err);
    return NextResponse.json({ status: false, rawSlots: [], formattedSlots: [] }, { status: 500 });
  }
}
