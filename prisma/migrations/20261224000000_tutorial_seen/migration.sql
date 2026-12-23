-- The tutorial opens by itself once per account
ALTER TABLE "User" ADD COLUMN "tutorialSeen" BOOLEAN NOT NULL DEFAULT false;
