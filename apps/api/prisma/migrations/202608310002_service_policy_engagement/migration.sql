CREATE TYPE "ServiceRequestStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_ON_EMPLOYEE', 'RESOLVED', 'CLOSED');
CREATE TYPE "RequestPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
CREATE TYPE "PolicyStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "EngagementPulseStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');

CREATE TABLE "ServiceRequest" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "requesterUserId" TEXT NOT NULL,
  "assigneeUserId" TEXT,
  "category" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "priority" "RequestPriority" NOT NULL DEFAULT 'NORMAL',
  "status" "ServiceRequestStatus" NOT NULL DEFAULT 'OPEN',
  "resolutionNote" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CompanyPolicy" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" "PolicyStatus" NOT NULL DEFAULT 'DRAFT',
  "requiresAcknowledgement" BOOLEAN NOT NULL DEFAULT true,
  "publishedAt" TIMESTAMP(3),
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CompanyPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PolicyAcknowledgement" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "policyId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PolicyAcknowledgement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EngagementPulse" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "status" "EngagementPulseStatus" NOT NULL DEFAULT 'DRAFT',
  "minimumResponses" INTEGER NOT NULL DEFAULT 3,
  "opensAt" TIMESTAMP(3) NOT NULL,
  "closesAt" TIMESTAMP(3) NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EngagementPulse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EngagementResponse" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "pulseId" TEXT NOT NULL,
  "respondentHash" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "comment" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EngagementResponse_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ServiceRequest_organizationId_status_priority_createdAt_idx" ON "ServiceRequest"("organizationId", "status", "priority", "createdAt");
CREATE INDEX "ServiceRequest_organizationId_requesterUserId_createdAt_idx" ON "ServiceRequest"("organizationId", "requesterUserId", "createdAt");
CREATE INDEX "ServiceRequest_organizationId_assigneeUserId_status_idx" ON "ServiceRequest"("organizationId", "assigneeUserId", "status");
CREATE UNIQUE INDEX "CompanyPolicy_organizationId_code_version_key" ON "CompanyPolicy"("organizationId", "code", "version");
CREATE INDEX "CompanyPolicy_organizationId_status_publishedAt_idx" ON "CompanyPolicy"("organizationId", "status", "publishedAt");
CREATE UNIQUE INDEX "PolicyAcknowledgement_organizationId_policyId_userId_key" ON "PolicyAcknowledgement"("organizationId", "policyId", "userId");
CREATE INDEX "PolicyAcknowledgement_organizationId_userId_acknowledgedAt_idx" ON "PolicyAcknowledgement"("organizationId", "userId", "acknowledgedAt");
CREATE INDEX "EngagementPulse_organizationId_status_closesAt_idx" ON "EngagementPulse"("organizationId", "status", "closesAt");
CREATE UNIQUE INDEX "EngagementResponse_organizationId_pulseId_respondentHash_key" ON "EngagementResponse"("organizationId", "pulseId", "respondentHash");
CREATE INDEX "EngagementResponse_organizationId_pulseId_createdAt_idx" ON "EngagementResponse"("organizationId", "pulseId", "createdAt");

ALTER TABLE "ServiceRequest" ADD CONSTRAINT "ServiceRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServiceRequest" ADD CONSTRAINT "ServiceRequest_requesterUserId_fkey" FOREIGN KEY ("requesterUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ServiceRequest" ADD CONSTRAINT "ServiceRequest_assigneeUserId_fkey" FOREIGN KEY ("assigneeUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompanyPolicy" ADD CONSTRAINT "CompanyPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompanyPolicy" ADD CONSTRAINT "CompanyPolicy_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PolicyAcknowledgement" ADD CONSTRAINT "PolicyAcknowledgement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PolicyAcknowledgement" ADD CONSTRAINT "PolicyAcknowledgement_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "CompanyPolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PolicyAcknowledgement" ADD CONSTRAINT "PolicyAcknowledgement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementPulse" ADD CONSTRAINT "EngagementPulse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementResponse" ADD CONSTRAINT "EngagementResponse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementResponse" ADD CONSTRAINT "EngagementResponse_pulseId_fkey" FOREIGN KEY ("pulseId") REFERENCES "EngagementPulse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
