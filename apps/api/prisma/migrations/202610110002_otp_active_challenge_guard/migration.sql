CREATE UNIQUE INDEX "MfaChallenge_userId_purpose_active_key"
  ON "MfaChallenge"("userId", "purpose")
  WHERE "usedAt" IS NULL;
