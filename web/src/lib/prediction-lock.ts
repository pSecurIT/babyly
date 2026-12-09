import type { Prisma } from "@prisma/client";

// Both confirmation and prediction writes must acquire this transaction-scoped lock.
export async function lockPredictionWrites(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(741982, 1)`;
}
