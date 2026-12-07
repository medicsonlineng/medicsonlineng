import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getPrimaryCurrency } from "@/lib/settings";
import { dispatchNotification, logActivity } from "@/lib/notifications";
import { CommissionEarning, EmployeeEarning, User, createWithAutoId } from "@/models";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const roleType = (request.nextUrl.searchParams.get("type") || "doctor").toLowerCase(); // doctor | vendor | pharma
  const currency = await getPrimaryCurrency();

  const userQuery: Record<string, unknown> = { user_type: roleType, deleted_at: null };
  if (session.roles.includes(roleType) && !session.roles.includes("admin") && !session.roles.includes("demo_admin")) {
    userQuery.id = session.id;
  }

  const [staff, comms, payouts] = await Promise.all([
    User.find(userQuery).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    CommissionEarning.find({ user_type: roleType }).lean<Array<Record<string, unknown>>>(),
    EmployeeEarning.find({ user_type: roleType }).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
  ]);

  const rows = staff.map((u) => {
    const uid = Number(u.id);
    const mine = comms.filter((c) => Number(c.employee_id) === uid);
    const myPayouts = payouts.filter((p) => Number(p.employee_id) === uid);
    const totalCommission = mine.reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const unpaidCommission = mine
      .filter((c) => c.commission_status === "unpaid")
      .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const paidCommission = mine
      .filter((c) => c.commission_status === "paid")
      .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
    const totalPaidOut = myPayouts.reduce((s, p) => s + Number(p.total_amount || 0), 0);

    return {
      employee_id: uid,
      full_name: `${u.first_name || ""} ${u.last_name || ""}`.trim(),
      email: u.email,
      mobile: u.mobile,
      total_appointments: mine.length,
      total_commission: Math.round(totalCommission * 100) / 100,
      unpaid_amount: Math.round(unpaidCommission * 100) / 100,
      paid_amount: Math.round(Math.max(paidCommission, totalPaidOut) * 100) / 100,
      payout_count: myPayouts.length,
    };
  });

  return NextResponse.json({ status: true, currency, data: rows });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();
  const employeeId = Number(body.employee_id || 0);
  const userType = String(body.user_type || "doctor");
  const paymentType = String(body.payment_type || "bank");
  const description = String(body.description || "Commission Payout");

  if (!employeeId) {
    return NextResponse.json({ status: false, message: "Missing employee_id" }, { status: 422 });
  }

  const unpaidDocs = await CommissionEarning.find({
    employee_id: employeeId,
    user_type: userType,
    commission_status: "unpaid",
  }).lean<Array<Record<string, unknown>>>();

  const unpaidTotal =
    Math.round(unpaidDocs.reduce((s, c) => s + Number(c.commission_amount || 0), 0) * 100) / 100;
  const amount = Number(body.amount || unpaidTotal);

  if (amount <= 0) {
    return NextResponse.json({ status: false, message: "No unpaid commission balance to settle." }, { status: 422 });
  }

  await createWithAutoId(EmployeeEarning, "employee_earnings", {
    employee_id: employeeId,
    description,
    total_amount: amount,
    payment_date: new Date().toISOString().slice(0, 10),
    payment_type: paymentType,
    commission_amount: amount,
    user_type: userType,
    created_by: session.id,
  });

  if (unpaidDocs.length) {
    await CommissionEarning.updateMany(
      { id: { $in: unpaidDocs.map((d) => Number(d.id)) } },
      { $set: { commission_status: "paid", updated_at: new Date() } }
    );
  }

  await dispatchNotification({
    type: "doctor_payout",
    variables: { employee_id: employeeId, total_amount: amount, payment_type: paymentType },
    recipientUserIds: [employeeId],
  });

  await logActivity({
    logName: "payouts",
    event: "created",
    description: `Settled ${userType} payout #${employeeId} amount ${amount}`,
    causerId: session.id,
  });

  return NextResponse.json({ status: true, message: `Payout of ${amount.toFixed(2)} recorded!` });
}
