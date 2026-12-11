import { createHmac, timingSafeEqual } from "crypto";
import { and, asc, desc, eq, gte, lte, ne } from "drizzle-orm";
import { withTenant } from "../db/tenant";
import { getAppPool } from "../db/client";
import {
  appointments,
  appointmentStatusHistory,
  patients,
  practiceSettings,
  whatsappConversations,
  whatsappMessages,
  whatsappReminders,
  whatsappRoutes,
} from "../db/schema";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import { decryptSecret, encryptSecret, hashToken } from "../crypto";
import { addDays, endOfZonedDay, startOfZonedDay, weekdayIndex, zonedDate, zonedLocalToUtc } from "../timezone";
import { formatDateTime } from "../format";

type Draft = {
  date?: string;
  slots?: { start: string; end: string; label: string }[];
  start?: string;
  end?: string;
  cancelIds?: string[];
  candidates?: string[];
};

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function phoneKey(value: string): string {
  const raw = digits(value);
  return raw.slice(-9);
}

function copy(locale: string, key: string, vars: Record<string, string> = {}): string {
  const en: Record<string, string> = {
    unlinked: "This number is not linked to a patient file at {practice}. Please contact the practice.",
    chooseFile: "More than one file uses this number. Reply with the File ID.",
    unknownFile: "That File ID does not match this number. Reply with the File ID.",
    menu: "Hello {name}. Reply with a number:\n1 Book an appointment\n2 View upcoming appointments\n3 Cancel an appointment\n4 Help",
    askDate: "Reply with the appointment date as YYYY-MM-DD.",
    badDate: "Use a date in the form YYYY-MM-DD.",
    pastDate: "Choose today or a later date.",
    farDate: "Choose a date within the next 90 days.",
    closed: "The practice is closed on that date. Reply with another date.",
    noSlots: "No appointment times are available on that date. Reply with another date.",
    slots: "Available times:\n{slots}\nReply with the number of the time you want.",
    badSlot: "Reply with the number of an available time.",
    confirm: "Book {when}? Reply YES to confirm or NO to cancel.",
    booked: "Your appointment is booked for {when}.",
    declined: "The booking was not saved. Reply MENU to start again.",
    upcoming: "Upcoming appointments:\n{items}",
    none: "There are no upcoming appointments on this file.",
    cancelPick: "Reply with the number of the appointment to cancel:\n{items}",
    cancelConfirm: "Cancel the appointment on {when}? Reply YES to confirm or NO to keep it.",
    cancelled: "The appointment on {when} has been cancelled.",
    help: "Reply MENU for the appointment options. Messages here are used for booking, reminders, and cancellations.",
    reminder: "Reminder from {practice}: you have an appointment on {when}. Reply 3 to cancel, or contact the practice if you need to change it.",
    disabled: "WhatsApp booking is not available for this practice.",
  };
  const fr: Record<string, string> = {
    unlinked: "Ce numéro n'est lié à aucun dossier patient chez {practice}. Veuillez contacter le cabinet.",
    chooseFile: "Plusieurs dossiers utilisent ce numéro. Répondez avec l'identifiant du dossier.",
    unknownFile: "Cet identifiant ne correspond pas à ce numéro. Répondez avec l'identifiant du dossier.",
    menu: "Bonjour {name}. Répondez avec un numéro :\n1 Prendre un rendez-vous\n2 Voir les rendez-vous à venir\n3 Annuler un rendez-vous\n4 Aide",
    askDate: "Répondez avec la date du rendez-vous au format AAAA-MM-JJ.",
    badDate: "Utilisez une date au format AAAA-MM-JJ.",
    pastDate: "Choisissez la date du jour ou une date ultérieure.",
    farDate: "Choisissez une date dans les 90 prochains jours.",
    closed: "Le cabinet est fermé ce jour-là. Répondez avec une autre date.",
    noSlots: "Aucun horaire n'est disponible ce jour-là. Répondez avec une autre date.",
    slots: "Horaires disponibles :\n{slots}\nRépondez avec le numéro de l'horaire souhaité.",
    badSlot: "Répondez avec le numéro d'un horaire disponible.",
    confirm: "Réserver {when} ? Répondez OUI pour confirmer ou NON pour annuler.",
    booked: "Votre rendez-vous est réservé pour {when}.",
    declined: "La réservation n'a pas été enregistrée. Répondez MENU pour recommencer.",
    upcoming: "Rendez-vous à venir :\n{items}",
    none: "Aucun rendez-vous à venir n'est enregistré pour ce dossier.",
    cancelPick: "Répondez avec le numéro du rendez-vous à annuler :\n{items}",
    cancelConfirm: "Annuler le rendez-vous du {when} ? Répondez OUI pour confirmer ou NON pour le conserver.",
    cancelled: "Le rendez-vous du {when} a été annulé.",
    help: "Répondez MENU pour les options de rendez-vous. Ces messages servent à la réservation, aux rappels et aux annulations.",
    reminder: "Rappel de {practice} : vous avez un rendez-vous le {when}. Répondez 3 pour annuler, ou contactez le cabinet pour le modifier.",
    disabled: "La réservation par WhatsApp n'est pas disponible pour ce cabinet.",
  };
  const table = locale === "fr" ? fr : en;
  return (table[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function yes(value: string): boolean {
  return ["yes", "y", "oui", "o"].includes(value.trim().toLowerCase());
}

function no(value: string): boolean {
  return ["no", "n", "non"].includes(value.trim().toLowerCase());
}

export async function getWhatsAppSettings(workspace: Workspace) {
  if (!can(workspace, "admin.settings.edit") && !can(workspace, "appointments.read")) {
    throw new AppError("errors.forbidden", 403);
  }
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, workspace.practiceId)).limit(1);
    const settings = rows[0];
    if (!settings) throw new AppError("errors.notFound", 404);
    return {
      enabled: settings.whatsappEnabled,
      phoneNumberId: settings.whatsappPhoneNumberId,
      displayNumber: settings.whatsappDisplayNumber,
      hasAccessToken: Boolean(settings.whatsappAccessTokenEncrypted),
      hasVerifyToken: Boolean(settings.whatsappVerifyTokenHash),
      hasAppSecret: Boolean(settings.whatsappAppSecretEncrypted),
      remindersEnabled: settings.whatsappRemindersEnabled,
      reminderHours: settings.whatsappReminderHours,
      bookingOpen: settings.bookingOpen,
      bookingClose: settings.bookingClose,
      bookingSlotMinutes: settings.bookingSlotMinutes,
      bookingDays: settings.bookingDays,
      deliveryReady: Boolean(settings.whatsappEnabled && settings.whatsappPhoneNumberId && settings.whatsappAccessTokenEncrypted),
    };
  });
}

export async function saveWhatsAppSettings(
  workspace: Workspace,
  input: {
    enabled: boolean;
    phoneNumberId: string;
    displayNumber: string;
    accessToken: string;
    verifyToken: string;
    appSecret: string;
    remindersEnabled: boolean;
    reminderHours: number;
    bookingOpen: string;
    bookingClose: string;
    bookingSlotMinutes: number;
    bookingDays: string;
  },
) {
  if (!can(workspace, "admin.settings.edit")) throw new AppError("errors.forbidden", 403);
  if (input.enabled && !input.phoneNumberId.trim()) throw new AppError("common.required");
  const bookingOpen = input.bookingOpen || "08:00";
  const bookingClose = input.bookingClose || "17:00";
  if (!validTime(bookingOpen) || !validTime(bookingClose) || bookingOpen >= bookingClose) {
    throw new AppError("whatsapp.hoursInvalid");
  }
  const hours = Math.min(168, Math.max(1, input.reminderHours || 24));
  const slot = Math.min(180, Math.max(15, input.bookingSlotMinutes || 45));
  try {
    return await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const current = await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, workspace.practiceId)).limit(1);
    if (!current[0]) throw new AppError("errors.notFound", 404);
    const verifyHash = input.verifyToken.trim() ? hashToken(input.verifyToken.trim()) : current[0].whatsappVerifyTokenHash;
    if (input.enabled && !verifyHash) throw new AppError("whatsapp.verifyRequired");
    await db
      .update(practiceSettings)
      .set({
        whatsappEnabled: input.enabled,
        whatsappPhoneNumberId: input.phoneNumberId.trim(),
        whatsappDisplayNumber: input.displayNumber.trim(),
        whatsappAccessTokenEncrypted: input.accessToken.trim()
          ? encryptSecret(input.accessToken.trim())
          : current[0].whatsappAccessTokenEncrypted,
        whatsappVerifyTokenHash: verifyHash,
        whatsappAppSecretEncrypted: input.appSecret.trim()
          ? encryptSecret(input.appSecret.trim())
          : current[0].whatsappAppSecretEncrypted,
        whatsappRemindersEnabled: input.remindersEnabled,
        whatsappReminderHours: hours,
        bookingOpen,
        bookingClose,
        bookingSlotMinutes: slot,
        bookingDays: input.bookingDays || "1,2,3,4,5",
        updatedAt: new Date(),
      })
      .where(eq(practiceSettings.practiceId, workspace.practiceId));
    await db.delete(whatsappRoutes).where(eq(whatsappRoutes.practiceId, workspace.practiceId));
    if (input.enabled && input.phoneNumberId.trim() && verifyHash) {
      await db.insert(whatsappRoutes).values({
        phoneNumberId: input.phoneNumberId.trim(),
        practiceId: workspace.practiceId,
        verifyTokenHash: verifyHash,
      });
    }
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "whatsapp.settings",
      targetType: "practice_settings",
      targetId: workspace.practiceId,
      outcome: "success",
    });
  });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String((error as { code?: string }).code) : "";
    if (code === "23505") throw new AppError("whatsapp.numberInUse");
    throw error;
  }
}

async function deliver(practiceId: string, userId: string, phone: string, body: string, appointmentId?: string) {
  return withTenant({ practiceId, userId }, async ({ db }) => {
    const settingsRows = await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, practiceId)).limit(1);
    const settings = settingsRows[0];
    let status = "stored";
    let providerMessageId: string | null = null;
    if (settings?.whatsappEnabled && settings.whatsappPhoneNumberId && settings.whatsappAccessTokenEncrypted) {
      try {
        const token = decryptSecret(settings.whatsappAccessTokenEncrypted);
        const response = await fetch(`https://graph.facebook.com/v21.0/${settings.whatsappPhoneNumberId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: digits(phone),
            type: "text",
            text: { body: body.slice(0, 3500) },
          }),
        });
        const payload = (await response.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
        status = response.ok ? "sent" : "failed";
        providerMessageId = payload?.messages?.[0]?.id ?? null;
      } catch {
        status = "failed";
      }
    }
    const conversation = await db
      .select()
      .from(whatsappConversations)
      .where(and(eq(whatsappConversations.practiceId, practiceId), eq(whatsappConversations.phone, phoneKey(phone))))
      .limit(1);
    await db.insert(whatsappMessages).values({
      practiceId,
      conversationId: conversation[0]?.id,
      appointmentId,
      direction: "outbound",
      phone: phoneKey(phone),
      body,
      status,
      providerMessageId,
    });
    return status;
  });
}

async function listOpenSlots(
  db: Parameters<Parameters<typeof withTenant>[1]>[0] extends never ? never : import("../db/client").Database,
  practiceId: string,
  date: string,
  settings: typeof practiceSettings.$inferSelect,
  patientId: string,
) {
  const days = settings.bookingDays.split(",").map((item) => item.trim());
  const weekday = weekdayIndex(date);
  const isoDay = weekday === 0 ? 7 : weekday;
  if (!days.includes(String(isoDay))) return [];
  const open = settings.bookingOpen || "08:00";
  const close = settings.bookingClose || "17:00";
  const slot = settings.bookingSlotMinutes || 45;
  const [openH, openM] = open.split(":").map(Number);
  const [closeH, closeM] = close.split(":").map(Number);
  const startMinutes = openH * 60 + openM;
  const endMinutes = closeH * 60 + closeM;
  const existing = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.practiceId, practiceId),
        ne(appointments.status, "cancelled"),
        gte(appointments.startsAt, startOfZonedDay(date, settings.timezone)),
        lte(appointments.startsAt, endOfZonedDay(date, settings.timezone)),
      ),
    );
  const slots: { start: string; end: string; label: string }[] = [];
  for (let minute = startMinutes; minute + slot <= endMinutes; minute += slot) {
    const hh = String(Math.floor(minute / 60)).padStart(2, "0");
    const mm = String(minute % 60).padStart(2, "0");
    const endMinute = minute + slot;
    const eh = String(Math.floor(endMinute / 60)).padStart(2, "0");
    const em = String(endMinute % 60).padStart(2, "0");
    const start = zonedLocalToUtc(`${date}T${hh}:${mm}`, settings.timezone);
    const end = zonedLocalToUtc(`${date}T${eh}:${em}`, settings.timezone);
    if (start.getTime() <= Date.now()) continue;
    const clash = existing.some((row) => row.startsAt < end && row.endsAt > start);
    const patientClash = existing.some((row) => row.patientId === patientId && row.startsAt < end && row.endsAt > start);
    if (clash || patientClash) continue;
    slots.push({ start: start.toISOString(), end: end.toISOString(), label: `${hh}:${mm}` });
  }
  return slots.slice(0, 12);
}

async function upcomingFor(db: import("../db/client").Database, practiceId: string, patientId: string) {
  const rows = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.practiceId, practiceId),
        eq(appointments.patientId, patientId),
        eq(appointments.status, "booked"),
        gte(appointments.startsAt, new Date()),
      ),
    )
    .orderBy(asc(appointments.startsAt));
  return rows.slice(0, 8);
}

export async function handleInboundWhatsApp(input: {
  practiceId: string;
  phone: string;
  body: string;
  providerMessageId?: string;
}) {
  const phone = phoneKey(input.phone);
  const text = input.body.trim().slice(0, 500);
  if (!phone || !text) return;
  const userId = "whatsapp";
  const reply = await withTenant({ practiceId: input.practiceId, userId }, async ({ db }) => {
    if (input.providerMessageId) {
      const existing = await db
        .select({ id: whatsappMessages.id })
        .from(whatsappMessages)
        .where(and(eq(whatsappMessages.practiceId, input.practiceId), eq(whatsappMessages.providerMessageId, input.providerMessageId)))
        .limit(1);
      if (existing[0]) return null;
    }
    const settingsRows = await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, input.practiceId)).limit(1);
    const settings = settingsRows[0];
    if (!settings?.whatsappEnabled) return { phone, locale: "en", body: copy("en", "disabled") };

    await db
      .insert(whatsappConversations)
      .values({ practiceId: input.practiceId, phone, state: "menu", draft: {} })
      .onConflictDoNothing({ target: [whatsappConversations.practiceId, whatsappConversations.phone] });
    const conversation = (
      await db
        .select()
        .from(whatsappConversations)
        .where(and(eq(whatsappConversations.practiceId, input.practiceId), eq(whatsappConversations.phone, phone)))
        .limit(1)
        .for("update")
    )[0];
    if (!conversation) throw new AppError("errors.generic");
    await db.insert(whatsappMessages).values({
      practiceId: input.practiceId,
      conversationId: conversation.id,
      direction: "inbound",
      phone,
      body: text,
      status: "received",
      providerMessageId: input.providerMessageId,
    });

    const locale = /^fr\b|français|francais/i.test(text) ? "fr" : /^en\b|english/i.test(text) ? "en" : conversation.locale;
    const people = await db.select().from(patients).where(and(eq(patients.practiceId, input.practiceId), eq(patients.status, "active")));
    const matches = people.filter((person) => phoneKey(person.phone) === phone && phoneKey(person.phone).length >= 7);
    let patient = conversation.patientId ? matches.find((person) => person.id === conversation.patientId) ?? people.find((person) => person.id === conversation.patientId) : undefined;
    let state = conversation.state;
    let draft = (conversation.draft ?? {}) as Draft;
    let body = "";

    if (!patient && matches.length === 1) patient = matches[0];
    if (!patient && matches.length > 1 && state !== "file") {
      state = "file";
      draft = { candidates: matches.map((person) => person.id) };
      body = copy(locale, "chooseFile");
    } else if (!patient && matches.length === 0) {
      body = copy(locale, "unlinked", { practice: settings.displayName });
      state = "menu";
    } else if (state === "file") {
      const chosen = matches.find((person) => person.fileId === text.replace(/\s/g, ""));
      if (!chosen) body = copy(locale, "unknownFile");
      else {
        patient = chosen;
        state = "menu";
        body = copy(locale, "menu", { name: chosen.firstName });
      }
    }

    const command = text.toLowerCase();
    const restart = ["menu", "hi", "hello", "bonjour"].includes(command);

    if (!body && patient) {
      if (restart) {
        state = "menu";
        draft = {};
        body = copy(locale, "menu", { name: patient.firstName });
      } else if (state === "menu" && command === "4") {
        body = copy(locale, "help");
        state = "menu";
      } else if (state === "menu" && command === "1") {
        state = "date";
        body = copy(locale, "askDate");
      } else if (state === "menu" && command === "2") {
        const rows = await upcomingFor(db, input.practiceId, patient.id);
        body = rows.length
          ? copy(locale, "upcoming", {
              items: rows.map((row, index) => `${index + 1}. ${formatDateTime(row.startsAt, locale === "fr" ? "fr" : "en", settings.timezone)}`).join("\n"),
            })
          : copy(locale, "none");
        state = "menu";
      } else if (state === "menu" && command === "3") {
        const rows = await upcomingFor(db, input.practiceId, patient.id);
        if (!rows.length) {
          body = copy(locale, "none");
          state = "menu";
        } else {
          draft = { cancelIds: rows.map((row) => row.id) };
          state = "cancel";
          body = copy(locale, "cancelPick", {
            items: rows.map((row, index) => `${index + 1}. ${formatDateTime(row.startsAt, locale === "fr" ? "fr" : "en", settings.timezone)}`).join("\n"),
          });
        }
      } else if (state === "menu") {
        body = copy(locale, "menu", { name: patient.firstName });
      } else if (state === "date") {
        if (!validDate(text)) body = copy(locale, "badDate");
        else if (text < zonedDate(new Date(), settings.timezone)) body = copy(locale, "pastDate");
        else if (text > addDays(zonedDate(new Date(), settings.timezone), 90)) body = copy(locale, "farDate");
        else {
          const days = settings.bookingDays.split(",").map((item) => item.trim());
          const weekday = weekdayIndex(text);
          const isoDay = weekday === 0 ? 7 : weekday;
          if (!days.includes(String(isoDay))) body = copy(locale, "closed");
          else {
            const slots = await listOpenSlots(db, input.practiceId, text, settings, patient.id);
            if (!slots.length) body = copy(locale, "noSlots");
            else {
              draft = { date: text, slots };
              state = "slot";
              body = copy(locale, "slots", { slots: slots.map((slot, index) => `${index + 1}. ${slot.label}`).join("\n") });
            }
          }
        }
      } else if (state === "slot") {
        const index = Number(text) - 1;
        const slot = draft.slots?.[index];
        if (!slot) body = copy(locale, "badSlot");
        else {
          draft = { ...draft, start: slot.start, end: slot.end };
          state = "confirm";
          body = copy(locale, "confirm", {
            when: formatDateTime(slot.start, locale === "fr" ? "fr" : "en", settings.timezone),
          });
        }
      } else if (state === "confirm") {
        if (yes(text) && draft.start && draft.end) {
          const start = new Date(draft.start);
          const end = new Date(draft.end);
          const clash = await db
            .select()
            .from(appointments)
            .where(and(eq(appointments.practiceId, input.practiceId), ne(appointments.status, "cancelled")));
          const overlap = clash.some((row) => row.startsAt < end && row.endsAt > start);
          if (overlap) {
            state = "date";
            body = copy(locale, "noSlots");
          } else {
            const inserted = await db
              .insert(appointments)
              .values({
                practiceId: input.practiceId,
                patientId: patient.id,
                startsAt: start,
                endsAt: end,
                type: "treatment",
                status: "booked",
                reason: "WhatsApp booking",
                notes: "",
                createdBy: "whatsapp",
              })
              .returning();
            await db.insert(appointmentStatusHistory).values({
              practiceId: input.practiceId,
              appointmentId: inserted[0].id,
              fromStatus: null,
              toStatus: "booked",
              actorId: "whatsapp",
            });
            await writeAudit(db, {
              practiceId: input.practiceId,
              actorId: null,
              action: "appointment.create",
              targetType: "appointment",
              targetId: inserted[0].id,
              outcome: "success",
              reason: "whatsapp",
            });
            state = "menu";
            draft = {};
            body = copy(locale, "booked", { when: formatDateTime(start, locale === "fr" ? "fr" : "en", settings.timezone) });
          }
        } else if (no(text) || yes(text)) {
          state = "menu";
          draft = {};
          body = copy(locale, "declined");
        } else {
          body = copy(locale, "confirm", {
            when: draft.start ? formatDateTime(draft.start, locale === "fr" ? "fr" : "en", settings.timezone) : "",
          });
        }
      } else if (state === "cancel") {
        const index = Number(text) - 1;
        const id = draft.cancelIds?.[index];
        if (!id) body = copy(locale, "badSlot");
        else {
          const rows = await upcomingFor(db, input.practiceId, patient.id);
          const row = rows.find((item) => item.id === id);
          draft = { ...draft, start: row?.startsAt.toISOString(), cancelIds: [id] };
          state = "cancelConfirm";
          body = copy(locale, "cancelConfirm", {
            when: row ? formatDateTime(row.startsAt, locale === "fr" ? "fr" : "en", settings.timezone) : "",
          });
        }
      } else if (state === "cancelConfirm") {
        const id = draft.cancelIds?.[0];
        if (yes(text) && id) {
          const rows = await db
            .select()
            .from(appointments)
            .where(and(eq(appointments.practiceId, input.practiceId), eq(appointments.id, id), eq(appointments.patientId, patient.id)))
            .limit(1);
          if (rows[0] && rows[0].status === "booked") {
            await db.update(appointments).set({ status: "cancelled", updatedAt: new Date() }).where(eq(appointments.id, id));
            await db.insert(appointmentStatusHistory).values({
              practiceId: input.practiceId,
              appointmentId: id,
              fromStatus: "booked",
              toStatus: "cancelled",
              actorId: "whatsapp",
            });
            await writeAudit(db, {
              practiceId: input.practiceId,
              actorId: null,
              action: "appointment.cancel",
              targetType: "appointment",
              targetId: id,
              outcome: "success",
              reason: "whatsapp",
            });
            body = copy(locale, "cancelled", {
              when: formatDateTime(rows[0].startsAt, locale === "fr" ? "fr" : "en", settings.timezone),
            });
          } else body = copy(locale, "none");
        } else body = copy(locale, "declined");
        state = "menu";
        draft = {};
      } else if (!body) {
        body = copy(locale, "menu", { name: patient.firstName });
        state = "menu";
      }
    }

    await db
      .update(whatsappConversations)
      .set({
        patientId: patient?.id ?? conversation.patientId,
        locale,
        state,
        draft,
        updatedAt: new Date(),
      })
      .where(eq(whatsappConversations.id, conversation.id));
    return { phone, locale, body };
  });

  if (reply?.body) await deliver(input.practiceId, userId, input.phone, reply.body);
}

export async function listWhatsAppActivity(workspace: Workspace) {
  if (!can(workspace, "appointments.read")) throw new AppError("errors.forbidden", 403);
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const messages = await db
      .select()
      .from(whatsappMessages)
      .where(eq(whatsappMessages.practiceId, workspace.practiceId))
      .orderBy(desc(whatsappMessages.createdAt))
      .limit(40);
    const reminders = await db
      .select()
      .from(whatsappReminders)
      .where(eq(whatsappReminders.practiceId, workspace.practiceId))
      .orderBy(desc(whatsappReminders.createdAt))
      .limit(20);
    const people = await db
      .select({
        id: patients.id,
        phone: patients.phone,
        firstName: patients.firstName,
        surname: patients.surname,
        fileId: patients.fileId,
      })
      .from(patients)
      .where(eq(patients.practiceId, workspace.practiceId));
    const labelFor = (phone: string) => {
      const match = people.find((person) => phoneKey(person.phone) === phone && phoneKey(person.phone).length >= 7);
      return match ? `${match.firstName} ${match.surname} · ${match.fileId}` : "";
    };
    const reminderRows = reminders.map((reminder) => {
      const person = people.find((item) => item.id === reminder.patientId);
      return {
        ...reminder,
        patientLabel: person ? `${person.firstName} ${person.surname} · ${person.fileId}` : "",
      };
    });
    return {
      messages: messages.map((message) => ({ ...message, patientLabel: labelFor(message.phone) })),
      reminders: reminderRows,
    };
  });
}

export async function sendAppointmentReminder(workspace: Workspace, appointmentId: string) {
  if (!can(workspace, "appointments.edit") && !can(workspace, "appointments.create")) {
    throw new AppError("errors.forbidden", 403);
  }
  const prepared = await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.practiceId, workspace.practiceId), eq(appointments.id, appointmentId)))
      .limit(1);
    const appointment = rows[0];
    if (!appointment || appointment.status !== "booked") throw new AppError("errors.notFound", 404);
    const patientRows = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, appointment.patientId)))
      .limit(1);
    const patient = patientRows[0];
    if (!patient?.phone) throw new AppError("whatsapp.noPhone");
    const settings = (await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, workspace.practiceId)).limit(1))[0];
    const conversation = (
      await db
        .select()
        .from(whatsappConversations)
        .where(and(eq(whatsappConversations.practiceId, workspace.practiceId), eq(whatsappConversations.phone, phoneKey(patient.phone))))
        .limit(1)
    )[0];
    const locale = conversation?.locale === "fr" ? "fr" : "en";
    const body = copy(locale, "reminder", {
      practice: settings?.displayName ?? workspace.displayName,
      when: formatDateTime(appointment.startsAt, locale, workspace.timezone),
    });
    await db
      .insert(whatsappReminders)
      .values({
        practiceId: workspace.practiceId,
        appointmentId,
        patientId: patient.id,
        status: "queued",
      })
      .onConflictDoUpdate({
        target: [whatsappReminders.practiceId, whatsappReminders.appointmentId],
        set: { status: "queued" },
      });
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "whatsapp.reminder",
      targetType: "appointment",
      targetId: appointmentId,
      outcome: "success",
    });
    return { phone: patient.phone, body };
  });
  const status = await deliver(workspace.practiceId, workspace.user.id, prepared.phone, prepared.body, appointmentId);
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await db
      .update(whatsappReminders)
      .set({ status, sentAt: new Date() })
      .where(and(eq(whatsappReminders.practiceId, workspace.practiceId), eq(whatsappReminders.appointmentId, appointmentId)));
  });
  return status;
}

export async function sendDueReminders(practiceId: string) {
  const due = await withTenant({ practiceId, userId: "whatsapp" }, async ({ db }) => {
    const settings = (await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, practiceId)).limit(1))[0];
    if (!settings?.whatsappEnabled || !settings.whatsappRemindersEnabled) return [];
    const until = new Date(Date.now() + settings.whatsappReminderHours * 60 * 60 * 1000);
    const rows = await db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.practiceId, practiceId),
          eq(appointments.status, "booked"),
          gte(appointments.startsAt, new Date()),
          lte(appointments.startsAt, until),
        ),
      );
    const sent = await db.select().from(whatsappReminders).where(eq(whatsappReminders.practiceId, practiceId));
    const sentIds = new Set(sent.filter((item) => item.status === "sent" || item.status === "stored").map((item) => item.appointmentId));
    const result: { appointmentId: string; phone: string; body: string; patientId: string }[] = [];
    for (const appointment of rows) {
      if (sentIds.has(appointment.id)) continue;
      const patient = (
        await db
          .select()
          .from(patients)
          .where(and(eq(patients.practiceId, practiceId), eq(patients.id, appointment.patientId)))
          .limit(1)
      )[0];
      if (!patient?.phone) continue;
      const conversation = (
        await db
          .select()
          .from(whatsappConversations)
          .where(and(eq(whatsappConversations.practiceId, practiceId), eq(whatsappConversations.phone, phoneKey(patient.phone))))
          .limit(1)
      )[0];
      const locale = conversation?.locale === "fr" ? "fr" : "en";
      result.push({
        appointmentId: appointment.id,
        patientId: patient.id,
        phone: patient.phone,
        body: copy(locale, "reminder", {
          practice: settings.displayName,
          when: formatDateTime(appointment.startsAt, locale, settings.timezone),
        }),
      });
    }
    return result;
  });
  for (const item of due) {
    await withTenant({ practiceId, userId: "whatsapp" }, async ({ db }) => {
      await db
        .insert(whatsappReminders)
        .values({
          practiceId,
          appointmentId: item.appointmentId,
          patientId: item.patientId,
          status: "queued",
        })
        .onConflictDoNothing();
    });
    const status = await deliver(practiceId, "whatsapp", item.phone, item.body, item.appointmentId);
    await withTenant({ practiceId, userId: "whatsapp" }, async ({ db }) => {
      await db
        .update(whatsappReminders)
        .set({ status, sentAt: new Date() })
        .where(and(eq(whatsappReminders.practiceId, practiceId), eq(whatsappReminders.appointmentId, item.appointmentId)));
    });
  }
  return due.length;
}

export async function practicesDueForReminders(): Promise<string[]> {
  const pool = getAppPool();
  const result = await pool.query<{ practice_id: string }>("SELECT practice_id FROM list_whatsapp_reminder_practices()");
  return result.rows.map((row) => row.practice_id);
}

export async function practiceForWhatsAppNumber(phoneNumberId: string): Promise<string | null> {
  const pool = getAppPool();
  const result = await pool.query<{ lookup_whatsapp_practice: string | null }>("SELECT lookup_whatsapp_practice($1)", [phoneNumberId]);
  return result.rows[0]?.lookup_whatsapp_practice ?? null;
}

export async function whatsappVerifyTokenMatches(token: string): Promise<boolean> {
  const pool = getAppPool();
  const result = await pool.query<{ lookup_whatsapp_verify: boolean }>("SELECT lookup_whatsapp_verify($1)", [hashToken(token)]);
  return Boolean(result.rows[0]?.lookup_whatsapp_verify);
}

export function whatsappSignatureValid(rawBody: string, signature: string | null, appSecret: string): boolean {
  if (!signature?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const received = signature.slice("sha256=".length);
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function appSecretForPractice(practiceId: string): Promise<string | null> {
  return withTenant({ practiceId, userId: "whatsapp" }, async ({ db }) => {
    const settings = (await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, practiceId)).limit(1))[0];
    if (!settings?.whatsappAppSecretEncrypted) return null;
    return decryptSecret(settings.whatsappAppSecretEncrypted);
  });
}
