# CitiSphere role-based user acceptance testing

Run UAT in staging with fictional data. Use a clean browser profile for each role so cookies and permissions cannot leak between scenarios.

## Preparation

1. Confirm `/api/v1/ready` returns `status: ready`.
2. Confirm the web `/api/health` route returns `status: ok`.
3. Confirm the worker reports a ready SMTP provider and the test inbox receives mail.
4. Create a fresh paired backup and complete `pnpm restore:drill`.
5. Run the automated role smoke test:

   ```powershell
   $env:CITISPHERE_UAT_PASSWORD = 'your-dedicated-uat-password'
   pnpm uat
   ```

6. Give each tester only their own account and company code. Do not share a common production password.

## Employee scenarios

| Scenario                        | Expected result                                                         | Pass |
| ------------------------------- | ----------------------------------------------------------------------- | ---- |
| Log in and log out              | Correct personal workspace opens; session ends after logout             | ☐    |
| Review and update profile       | Only the employee’s permitted personal fields are editable              | ☐    |
| Check in and check out          | Today’s attendance changes once and history remains visible             | ☐    |
| Request and cancel leave        | Balance, dates and request status stay consistent                       | ☐    |
| Upload and download a document  | Own document is stored and downloaded; another employee is inaccessible | ☐    |
| Review pay and benefits         | Only own approved payslips and eligible benefits are visible            | ☐    |
| Goals, learning and performance | Own records load and allowed updates persist after refresh              | ☐    |
| Submit an HR request            | Request appears with its status and HR response                         | ☐    |
| Read and acknowledge a policy   | Acknowledgement is recorded once                                        | ☐    |
| Password recovery and security  | Reset email arrives; old sessions are revoked after password change     | ☐    |

## HR scenarios

| Scenario                          | Expected result                                                           | Pass |
| --------------------------------- | ------------------------------------------------------------------------- | ---- |
| Invite a new employee             | Single-use activation email arrives and account activates                 | ☐    |
| Import invitations                | Valid rows are accepted and invalid rows report actionable errors         | ☐    |
| Update employee employment data   | Change requires a reason and appears in history/audit                     | ☐    |
| Manage organization structure     | In-use departments/teams cannot be removed unsafely                       | ☐    |
| Approve or reject leave           | Employee balance, notification and audit record update atomically         | ☐    |
| Recruitment to hire               | Offer conversion creates account, employee, leave balances and onboarding | ☐    |
| Onboarding/offboarding templates  | Relative tasks instantiate and progress persists                          | ☐    |
| Payroll preparation               | HR prepares data but cannot perform executive-only approval               | ☐    |
| Policies, requests and engagement | Publishing, resolution and privacy thresholds behave as documented        | ☐    |
| Email operations                  | Failed messages can be reviewed and deliberately retried                  | ☐    |
| Audit and report export           | Actions are traceable and CSV respects organization scope                 | ☐    |

## Executive and department-head scenarios

| Scenario                  | Expected result                                                          | Pass |
| ------------------------- | ------------------------------------------------------------------------ | ---- |
| Open strategic dashboard  | Workforce metrics match the assigned organization/department scope       | ☐    |
| Browse people             | Department head cannot read employees outside the assigned department    | ☐    |
| Review workforce insights | Aggregates contain no unauthorized individual records                    | ☐    |
| Approve payroll           | Executive can approve a ready run but cannot rewrite HR preparation data | ☐    |
| Review talent/workload    | Results and exports respect scope after refresh and re-login             | ☐    |
| Attempt HR-only action    | The API returns 403 and no data changes                                  | ☐    |

## Usability and accessibility pass

- Complete every primary flow using keyboard only.
- Verify a visible focus indicator on links, controls, dialogs and navigation.
- Increase browser text to 200%; content must remain readable without lost controls.
- Check phone-width navigation and forms at approximately 390 CSS pixels.
- Verify loading, empty, success and error states use plain language.
- Confirm destructive actions clearly name their target and require deliberate confirmation.
- Confirm regular labels are at least 14px and body copy is at least 16px where practical.

## Issue severity

- **Blocker:** security/privacy breach, data corruption, cross-company access, unusable primary flow.
- **High:** role cannot complete a core workflow or receives the wrong decision/result.
- **Medium:** workaround exists but causes confusion, delay or accessibility failure.
- **Low:** visual or copy defect that does not prevent completion.

Alpha exit requires zero open blockers and zero open high-severity issues. Medium issues require an owner and target release.

## Sign-off

| Role                        | Tester | Build/commit | Result  | Date | Notes/evidence |
| --------------------------- | ------ | ------------ | ------- | ---- | -------------- |
| Employee                    |        |              | Pending |      |                |
| HR                          |        |              | Pending |      |                |
| Executive/department head   |        |              | Pending |      |                |
| Product owner/project guide |        |              | Pending |      |                |
