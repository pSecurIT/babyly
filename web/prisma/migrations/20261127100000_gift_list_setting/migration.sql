CREATE TABLE "site_settings" (
    "id" TEXT NOT NULL,
    "giftListUrl" TEXT,
    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "site_settings" ("id", "giftListUrl")
VALUES ('singleton', 'https://uwgeboortelijst.be/pages/lijst-code?id=RPBG6VFJHR');
