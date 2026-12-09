"use server";

import { redirect } from "next/navigation";
import { csrfTokenFromForm, validateCsrfToken } from "@/lib/csrf";
import { prisma } from "@/lib/db";
import { markCrossPromptSeen, readGuestSession } from "@/lib/session";
import { addressInputSchema, predictionInputSchema, toPredictedBirthAt } from "@/lib/validation";
import { lockPredictionWrites } from "@/lib/prediction-lock";
import { getPredictionDeadline } from "@/lib/prediction-deadline";

export async function submitPredictionAction(formData: FormData) {
  const session = await readGuestSession();
  if (!session) {
    redirect("/?auth=1");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/deelnemen/voorspelling/formulier?error=ongeldig");
  }

  const parsed = predictionInputSchema.safeParse({
    name: formData.get("name"),
    gender: formData.get("gender"),
    weightKg: formData.get("weightKg"),
    heightCm: formData.get("heightCm"),
    birthDate: formData.get("birthDate"),
    birthTime: formData.get("birthTime"),
  });

  if (!parsed.success) {
    redirect("/deelnemen/voorspelling/formulier?error=validatie");
  }

  const predictedBirthAt = toPredictedBirthAt(parsed.data.birthDate, parsed.data.birthTime);
  if (!predictedBirthAt) {
    redirect("/deelnemen/voorspelling/formulier?error=datumtijd");
  }

  const weightGrams = Math.round(parsed.data.weightKg * 1000);

  const result = await prisma.$transaction(async (tx) => {
    await lockPredictionWrites(tx);
    const setting = await tx.siteSetting.findUnique({
      where: { id: "singleton" },
      select: { predictionDeadline: true, predictionDeadlineConfigured: true },
    });
    const deadlineDate = getPredictionDeadline(setting);
    if (deadlineDate && new Date() > deadlineDate) {
      return "expired" as const;
    }
    const birthDetails = await tx.birthDetails.findUnique({
      where: { id: "singleton" },
      select: { id: true },
    });
    if (birthDetails) {
      return "closed" as const;
    }

    const existing = await tx.prediction.findUnique({
      where: { participantId: session.sub },
    });

    if (!existing) {
      await tx.prediction.create({
        data: {
          participantId: session.sub,
          predictedName: parsed.data.name,
          gender: parsed.data.gender,
          weightGrams,
          heightCm: parsed.data.heightCm,
          predictedBirthAt,
        },
      });
      return "created" as const;
    }

    await tx.prediction.update({
      where: { participantId: session.sub },
      data: {
        predictedName: parsed.data.name,
        gender: parsed.data.gender,
        weightGrams,
        heightCm: parsed.data.heightCm,
        predictedBirthAt,
      },
    });

    return "updated" as const;
  });

  if (result === "closed") {
    redirect("/deelnemen/voorspelling/formulier?error=gesloten");
  }
  if (result === "expired") {
    redirect("/deelnemen/voorspelling/formulier?error=verlopen");
  }
  await markCrossPromptSeen("predictionToAddress");
  redirect("/deelnemen/voorspelling/bedankt");
}

export async function submitAddressAction(formData: FormData) {
  const session = await readGuestSession();
  if (!session) {
    redirect("/?auth=1");
  }
  if (!(await validateCsrfToken(csrfTokenFromForm(formData)))) {
    redirect("/deelnemen/adres/formulier?error=ongeldig");
  }

  const parsed = addressInputSchema.safeParse({
    recipientName: formData.get("recipientName"),
    street: formData.get("street"),
    houseNumber: formData.get("houseNumber"),
    postalCode: formData.get("postalCode"),
    city: formData.get("city"),
    country: formData.get("country"),
  });

  if (!parsed.success) {
    redirect("/deelnemen/adres/formulier?error=validatie");
  }

  const existing = await prisma.addressCard.findUnique({
    where: { participantId: session.sub },
    select: { id: true },
  });

  if (existing) {
    await prisma.addressCard.update({
      where: { id: existing.id },
      data: {
        recipientName: parsed.data.recipientName,
        street: parsed.data.street,
        houseNumber: parsed.data.houseNumber,
        postalCode: parsed.data.postalCode,
        city: parsed.data.city,
        country: parsed.data.country,
      },
    });
  } else {
    await prisma.addressCard.create({
      data: {
        participantId: session.sub,
        recipientName: parsed.data.recipientName,
        street: parsed.data.street,
        houseNumber: parsed.data.houseNumber,
        postalCode: parsed.data.postalCode,
        city: parsed.data.city,
        country: parsed.data.country,
      },
    });
  }

  await markCrossPromptSeen("addressToPrediction");
  redirect("/deelnemen/adres/bedankt");
}
