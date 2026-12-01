import { prisma } from "@/lib/db";

export const DEFAULT_BANK_MESSAGE =
  "Wil je liever een centje geven, dat kan ook op het volgende rekeningnummer:";

export async function getGiftListUrl() {
  const setting = await prisma.siteSetting.findUnique({
    where: { id: "singleton" },
    select: { giftListUrl: true },
  });
  return setting?.giftListUrl ?? null;
}
