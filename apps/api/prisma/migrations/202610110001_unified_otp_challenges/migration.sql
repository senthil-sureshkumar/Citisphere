CREATE TYPE "OtpPurpose" AS ENUM ('LOGIN_VERIFICATION', 'EMAIL_VERIFICATION', 'PASSWORD_RESET');

ALTER TABLE "User"
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

-- Keep the existing table and rows so active login MFA challenges survive the
-- migration. Existing rows are login-verification challenges by definition.
ALTER TABLE "MfaChallenge"
  ADD COLUMN "purpose" "OtpPurpose" NOT NULL DEFAULT 'LOGIN_VERIFICATION',
  ADD COLUMN "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "lastSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

DROP INDEX "MfaChallenge_userId_expiresAt_idx";
CREATE INDEX "MfaChallenge_userId_purpose_expiresAt_idx"
  ON "MfaChallenge"("userId", "purpose", "expiresAt");
CREATE INDEX "MfaChallenge_organizationId_purpose_expiresAt_idx"
  ON "MfaChallenge"("organizationId", "purpose", "expiresAt");

ALTER TABLE "MfaChallenge"
  ADD CONSTRAINT "MfaChallenge_attempts_check" CHECK ("attempts" >= 0),
  ADD CONSTRAINT "MfaChallenge_maxAttempts_check" CHECK ("maxAttempts" > 0);
