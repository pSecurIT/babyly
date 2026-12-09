"use server";

import { redirect } from "next/navigation";
import { CLEAR_ADDRESSES_PHRASE, CLEAR_ALL_PHRASE, CLEAR_BIRTH_DETAILS_PHRASE, CLEAR_PREDICTIONS_PHRASE } from "@/lib/admin-clear-phrases";
import { csrfTokenFromForm, validateCsrfToken } from "@/lib/csrf";
import { buildAddressesCsv, buildPredictionsCsv } from "@/lib/csv";
import { prisma } from "@/lib/db";
import { sendCsvEmail } from "@/lib/email";
import { readAdminSession } from "@/lib/session";
import { lockPredictionWrites } from "@/lib/prediction-lock";
import { bankGiftSchema, birthDetailsInputSchema, confirmPhraseFieldSchema, giftListUrlSchema, predictionDeadlineSchema, toPredictedBirthAt, winnersPublicationSchema } from "@/lib/validation";

export async function saveBirthDetailsAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?birthDetails=csrf");
  }
  const parsed = birthDetailsInputSchema.safeParse({
    name: formData.get("name"),
    lastName: formData.get("lastName"),
    gender: formData.get("gender"),
    weightKg: formData.get("weightKg"),
    heightCm: formData.get("heightCm"),
    birthDate: formData.get("birthDate"),
    birthTime: formData.get("birthTime"),
  });
  if (!parsed.success) {
    redirect("/admin/instellingen?birthDetails=invalid");
  }
  const birthAt = toPredictedBirthAt(parsed.data.birthDate, parsed.data.birthTime);
  if (!birthAt) {
    redirect("/admin/instellingen?birthDetails=invalid");
  }

  const details = {
    name: parsed.data.name,
    lastName: parsed.data.lastName,
    gender: parsed.data.gender,
    weightGrams: Math.round(parsed.data.weightKg * 1000),
    heightCm: parsed.data.heightCm,
    birthAt,
  };
  await prisma.$transaction(async (tx) => {
    await lockPredictionWrites(tx);
    await tx.birthDetails.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", ...details },
      update: details,
    });
  });
  console.info("[admin-audit] birth_details_saved");
  redirect("/admin/instellingen?birthDetails=saved");
}

export async function clearBirthDetailsAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?birthDetails=csrf");
  }
  const confirmation = confirmPhraseFieldSchema.safeParse({ confirm: formData.get("confirm") });
  if (!confirmation.success || confirmation.data.confirm !== CLEAR_BIRTH_DETAILS_PHRASE) {
    redirect("/admin/instellingen?birthDetails=confirmation");
  }

  const result = await prisma.$transaction(async (tx) => {
    await lockPredictionWrites(tx);
    const deleted = await tx.birthDetails.deleteMany({ where: { id: "singleton" } });
    if (deleted.count > 0) {
      await tx.siteSetting.updateMany({ where: { id: "singleton" }, data: { winnersPublished: false } });
    }
    return deleted;
  });
  if (result.count === 0) {
    redirect("/admin/instellingen?birthDetails=missing");
  }
  console.info("[admin-audit] birth_details_cleared");
  redirect("/admin/instellingen?birthDetails=cleared");
}

export async function setWinnersVisibilityAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?visibility=csrf");
  }
  const winnersShowBirthDetails = formData.get("showBirthDetails") === "on";
  const winnersShowScoreDetails = formData.get("showScoreDetails") === "on";
  await prisma.siteSetting.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", winnersShowBirthDetails, winnersShowScoreDetails },
    update: { winnersShowBirthDetails, winnersShowScoreDetails },
  });
  console.info("[admin-audit] winners_visibility_saved");
  redirect("/admin/instellingen?visibility=saved");
}

export async function setWinnersPublicationAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?winners=csrf");
  }
  const parsed = winnersPublicationSchema.safeParse({ published: formData.get("published") });
  if (!parsed.success) {
    redirect("/admin/instellingen?winners=invalid");
  }
  const published = parsed.data.published === "true";
  const result = await prisma.$transaction(async (tx) => {
    await lockPredictionWrites(tx);
    if (published && !(await tx.birthDetails.findUnique({ where: { id: "singleton" }, select: { id: true } }))) {
      return "missing" as const;
    }
    await tx.siteSetting.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", winnersPublished: published },
      update: { winnersPublished: published },
    });
    return "saved" as const;
  });
  if (result === "missing") {
    redirect("/admin/instellingen?winners=missing");
  }
  console.info(published ? "[admin-audit] winners_published" : "[admin-audit] winners_unpublished");
  redirect(`/admin/instellingen?winners=${published ? "published" : "unpublished"}`);
}

export async function savePredictionDeadlineAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?predictionDeadline=csrf");
  }
  const parsed = predictionDeadlineSchema.safeParse({ predictionDeadline: formData.get("predictionDeadline") });
  if (!parsed.success) {
    redirect("/admin/instellingen?predictionDeadline=invalid");
  }
  const value = parsed.data.predictionDeadline;
  let predictionDeadline: Date | null = null;
  if (value) {
    const date = toPredictedBirthAt(value, "00:00");
    if (!date) {
      redirect("/admin/instellingen?predictionDeadline=invalid");
    }
    date.setDate(date.getDate() + 1);
    date.setMilliseconds(-1);
    predictionDeadline = date;
  }
  await prisma.$transaction(async (tx) => {
    await lockPredictionWrites(tx);
    await tx.siteSetting.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", predictionDeadline, predictionDeadlineConfigured: true },
      update: { predictionDeadline, predictionDeadlineConfigured: true },
    });
  });
  console.info("[admin-audit] prediction_deadline_saved");
  redirect("/admin/instellingen?predictionDeadline=saved");
}

export async function saveGiftListAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?giftList=csrf");
  }
  const parsed = giftListUrlSchema.safeParse({ giftListUrl: formData.get("giftListUrl") });
  if (!parsed.success) {
    redirect("/admin/instellingen?giftList=invalid");
  }

  const giftListUrl = parsed.data.giftListUrl || null;
  await prisma.siteSetting.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", giftListUrl },
    update: { giftListUrl },
  });
  console.info("[admin-audit] gift_list_updated");
  redirect("/admin/instellingen?giftList=saved");
}

export async function saveBankGiftAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?bankGift=csrf");
  }
  const parsed = bankGiftSchema.safeParse({
    bankAccount: formData.get("bankAccount"),
    bankMessage: formData.get("bankMessage"),
  });
  if (!parsed.success) {
    redirect("/admin/instellingen?bankGift=invalid");
  }

  const bankAccount = parsed.data.bankAccount || null;
  const bankMessage = parsed.data.bankMessage;
  await prisma.siteSetting.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", bankAccount, bankMessage },
    update: { bankAccount, bankMessage },
  });
  console.info("[admin-audit] bank_gift_updated");
  redirect("/admin/instellingen?bankGift=saved");
}

export async function deleteParticipantAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/voorspellingen?error=ongeldig");
  }

  const participantId = String(formData.get("participantId") || "");
  if (!participantId) {
    redirect("/admin/voorspellingen?error=ongeldig");
  }

  await prisma.participant.delete({ where: { id: participantId } });
  console.info("[admin-audit] participant_deleted");

  redirect("/admin/voorspellingen?deleted=1");
}

export async function resetPredictionAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/voorspellingen?error=ongeldig");
  }

  const participantId = String(formData.get("participantId") || "");
  if (!participantId) {
    redirect("/admin/voorspellingen?error=ongeldig");
  }

  await prisma.prediction.deleteMany({ where: { participantId } });
  console.info("[admin-audit] prediction_reset");

  redirect("/admin/voorspellingen?reset=1");
}

export async function purgeAllAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/instellingen?error=ongeldig");
  }
  const confirmParsed = confirmPhraseFieldSchema.safeParse({ confirm: formData.get("confirm") });
  if (!confirmParsed.success || confirmParsed.data.confirm !== CLEAR_ALL_PHRASE) {
    redirect("/admin/instellingen?error=bevestiging");
  }

  await prisma.$transaction([
    prisma.magicLinkToken.deleteMany({}),
    prisma.participant.deleteMany({}),
  ]);
  console.info("[admin-audit] participant_data_purged");

  redirect("/admin/instellingen?purged=1");
}

export async function clearPredictionsAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/voorspellingen?error=ongeldig");
  }
  const confirmParsed = confirmPhraseFieldSchema.safeParse({ confirm: formData.get("confirm") });
  if (!confirmParsed.success || confirmParsed.data.confirm !== CLEAR_PREDICTIONS_PHRASE) {
    redirect("/admin/voorspellingen?error=bevestiging");
  }

  await prisma.prediction.deleteMany({});
  console.info("[admin-audit] predictions_cleared");

  redirect("/admin/voorspellingen?cleared=1");
}

export async function resetAddressAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/adressen?error=ongeldig");
  }

  const participantId = String(formData.get("participantId") || "");
  if (!participantId) {
    redirect("/admin/adressen?error=ongeldig");
  }

  await prisma.addressCard.deleteMany({ where: { participantId } });
  console.info("[admin-audit] address_reset");

  redirect("/admin/adressen?reset=1");
}

export async function deleteAddressParticipantAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/adressen?error=ongeldig");
  }

  const participantId = String(formData.get("participantId") || "");
  if (!participantId) {
    redirect("/admin/adressen?error=ongeldig");
  }

  await prisma.participant.delete({ where: { id: participantId } });
  console.info("[admin-audit] participant_deleted");

  redirect("/admin/adressen?deleted=1");
}

export async function clearAddressesAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/adressen?error=ongeldig");
  }
  const confirmParsed = confirmPhraseFieldSchema.safeParse({ confirm: formData.get("confirm") });
  if (!confirmParsed.success || confirmParsed.data.confirm !== CLEAR_ADDRESSES_PHRASE) {
    redirect("/admin/adressen?error=bevestiging");
  }

  await prisma.addressCard.deleteMany({});
  console.info("[admin-audit] addresses_cleared");

  redirect("/admin/adressen?cleared=1");
}

export async function mailPredictionsCsvAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/voorspellingen?error=ongeldig");
  }

  const predictions = await prisma.prediction.findMany({
    select: {
      predictedName: true,
      gender: true,
      weightGrams: true,
      heightCm: true,
      predictedBirthAt: true,
      createdAt: true,
      participant: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const csv = buildPredictionsCsv(predictions);

  try {
    await sendCsvEmail({
      template: "csv_predictions",
      filename: "voorspellingen-export.csv",
      csv,
    });
  } catch {
    redirect("/admin/voorspellingen?error=mail");
  }

  console.info("[admin-audit] predictions_csv_emailed");
  redirect("/admin/voorspellingen?mailed=1");
}

export async function mailAddressesCsvAction(formData: FormData) {
  const session = await readAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/admin/adressen?error=ongeldig");
  }

  const addresses = await prisma.addressCard.findMany({
    select: {
      recipientName: true,
      street: true,
      houseNumber: true,
      postalCode: true,
      city: true,
      country: true,
      createdAt: true,
      participant: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const csv = buildAddressesCsv(addresses);

  try {
    await sendCsvEmail({
      template: "csv_addresses",
      filename: "adressen-export.csv",
      csv,
    });
  } catch {
    redirect("/admin/adressen?error=mail");
  }

  console.info("[admin-audit] addresses_csv_emailed");
  redirect("/admin/adressen?mailed=1");
}
