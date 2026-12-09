CREATE TABLE "birth_details" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gender" "Gender" NOT NULL,
    "weightGrams" INTEGER NOT NULL,
    "heightCm" INTEGER NOT NULL,
    "birthAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "birth_details_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "site_settings"
ADD COLUMN "predictionDeadline" TIMESTAMP(3),
ADD COLUMN "predictionDeadlineConfigured" BOOLEAN NOT NULL DEFAULT false;
