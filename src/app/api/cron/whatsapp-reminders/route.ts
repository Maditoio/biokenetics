import { NextRequest, NextResponse } from "next/server";
import { practicesDueForReminders, sendDueReminders } from "@/lib/services/whatsapp";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || header !== `Bearer ${secret}`) return new NextResponse(null, { status: 401 });
  const practices = await practicesDueForReminders();
  let sent = 0;
  for (const practiceId of practices) sent += await sendDueReminders(practiceId);
  return NextResponse.json({ ok: true, sent });
}
