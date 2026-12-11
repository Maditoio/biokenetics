import { NextRequest, NextResponse } from "next/server";
import {
  appSecretForPractice,
  handleInboundWhatsApp,
  practiceForWhatsAppNumber,
  whatsappSignatureValid,
  whatsappVerifyTokenMatches,
} from "@/lib/services/whatsapp";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token") ?? "";
  const challenge = request.nextUrl.searchParams.get("hub.challenge") ?? "";
  if (mode === "subscribe" && token && (await whatsappVerifyTokenMatches(token))) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse(null, { status: 403 });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!rateLimit("whatsapp-webhook", 120, 60_000)) return new NextResponse(null, { status: 429 });
  let payload: {
    entry?: {
      changes?: {
        value?: {
          metadata?: { phone_number_id?: string };
          messages?: { id?: string; from?: string; text?: { body?: string }; type?: string }[];
        };
      }[];
    }[];
  };
  try {
    payload = JSON.parse(raw) as typeof payload;
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const phoneNumberId = change.value?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      const practiceId = await practiceForWhatsAppNumber(phoneNumberId);
      if (!practiceId) continue;
      const secret = await appSecretForPractice(practiceId);
      if (secret && !whatsappSignatureValid(raw, request.headers.get("x-hub-signature-256"), secret)) {
        return new NextResponse(null, { status: 403 });
      }
      if (!secret && process.env.APP_ENV === "production") {
        return new NextResponse(null, { status: 403 });
      }
      for (const message of change.value?.messages ?? []) {
        if (message.type && message.type !== "text") continue;
        if (!message.from || !message.text?.body) continue;
        await handleInboundWhatsApp({
          practiceId,
          phone: message.from,
          body: message.text.body,
          providerMessageId: message.id,
        });
      }
    }
  }
  return NextResponse.json({ ok: true });
}
