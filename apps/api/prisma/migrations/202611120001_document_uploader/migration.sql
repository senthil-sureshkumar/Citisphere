-- Record who uploaded a document so deletion rights can follow provenance.
-- Additive and nullable: existing rows keep NULL (unknown) and no uploader is invented for them.
ALTER TABLE "EmployeeDocument" ADD COLUMN "uploadedByUserId" TEXT;

ALTER TABLE "EmployeeDocument"
  ADD CONSTRAINT "EmployeeDocument_uploadedByUserId_fkey"
  FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
