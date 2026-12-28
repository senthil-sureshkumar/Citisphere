'use client';

import { Clock3, ShieldCheck, TrendingUp, Users } from 'lucide-react';
import { WorkflowEmpty as Empty, WorkflowNotice as Notice } from '../shared/workflow-ui';
import { formatStatus, DataTable } from '../../ui-foundation';
import type { IntelligenceSection, InsightsSummary, WorkforceHistory } from './model';
import { formatDateTime } from '../shared/format';

export function HistorySection({ history }: { history: WorkforceHistory }) {
  return (
    <div className="insights-layout workforce-history-grid">
      <section className="security-card">
        <header>
          <span>
            <TrendingUp size={20} />
          </span>
          <div>
            <h3>Effective-dated headcount</h3>
            <p>{history.headcount.methodology}</p>
          </div>
        </header>
        {!history.headcount.range.complete && (
          <Notice
            text={
              history.headcount.range.coverageFrom
                ? `History begins ${history.headcount.range.coverageFrom}; earlier dates were not reconstructed.`
                : 'No effective-dated workforce fact coverage is available for this scope and period.'
            }
          />
        )}
        {history.headcount.points.length ? (
          <DataTable label="Headcount by date">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Active</th>
                  <th>Inactive</th>
                </tr>
              </thead>
              <tbody>
                {history.headcount.points.slice(-12).map((item) => (
                  <tr key={item.date}>
                    <td>{item.date}</td>
                    <td>{item.headcount}</td>
                    <td>{item.inactive}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTable>
        ) : (
          <Empty label="No workforce history in this range" />
        )}
      </section>
      <section className="security-card">
        <header>
          <span>
            <Users size={20} />
          </span>
          <div>
            <h3>Joins, exits and movement</h3>
            <p>Only recorded effective-dated workforce events are counted.</p>
          </div>
        </header>
        {history.joinsExits.points.length || history.movements.points.length ? (
          <>
            {history.joinsExits.points.length > 0 && (
              <DataTable label="Joins and exits">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Joins</th>
                      <th>Exits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.joinsExits.points.map((item) => (
                      <tr key={`join-exit-${item.date}`}>
                        <td>{item.date}</td>
                        <td>{item.joins}</td>
                        <td>{item.exits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
            )}
            {history.movements.points.length > 0 && (
              <DataTable label="Department and team movement">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Department moves</th>
                      <th>Team moves</th>
                      {history.movements.scope === 'DEPARTMENT' && (
                        <>
                          <th>In</th>
                          <th>Out</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {history.movements.points.map((item) => (
                      <tr key={`movement-${item.date}`}>
                        <td>{item.date}</td>
                        <td>{item.departmentMoves}</td>
                        <td>{item.teamMoves}</td>
                        {history.movements.scope === 'DEPARTMENT' && (
                          <>
                            <td>{item.inbound}</td>
                            <td>{item.outbound}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
            )}
          </>
        ) : (
          <Empty label="No recorded joins, exits or movements in range" />
        )}
      </section>
    </div>
  );
}

export function TrendsSection({ data, section }: { data: InsightsSummary; section: IntelligenceSection }) {
  return (
    <div className="insights-layout workforce-signal-grid is-single-section">
      {section === 'time' && (
        <section className="security-card">
          <header>
            <span>
              <Clock3 size={20} />
            </span>
            <div>
              <h3>Attendance and leave trend</h3>
              <p>
                {data.methodology.attendance} {data.methodology.leave}
              </p>
            </div>
          </header>
          {data.trends.attendance.length > 0 && (
            <DataTable label="Attendance by day">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Records</th>
                    <th>Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {data.trends.attendance.map((item) => (
                    <tr key={`attendance-${item.date}`}>
                      <td>{item.date}</td>
                      <td>{item.records}</td>
                      <td>{item.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTable>
          )}
          {data.trends.leave.length > 0 && (
            <DataTable label="Leave by day">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Requests</th>
                    <th>Approved days</th>
                    <th>Pending days</th>
                  </tr>
                </thead>
                <tbody>
                  {data.trends.leave.map((item) => (
                    <tr key={`leave-${item.date}`}>
                      <td>{item.date}</td>
                      <td>{item.requests}</td>
                      <td>{item.approvedDays}</td>
                      <td>{item.pendingDays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTable>
          )}
          {!data.trends.attendance.length && !data.trends.leave.length && <Empty label="No time records in range" />}
        </section>
      )}
      {section === 'performance' && (
        <section className="security-card">
          <header>
            <span>
              <TrendingUp size={20} />
            </span>
            <div>
              <h3>Engagement and performance trend</h3>
              <p>
                {data.methodology.engagement} {data.methodology.performance}
              </p>
            </div>
          </header>
          <div className="audit-brief">
            {data.trends.engagement.map((item) => (
              <article key={item.pulseId}>
                <span>{item.title}</span>
                <small>
                  {item.date} · {item.averageScore}/5 · {item.responseCount} protected responses
                </small>
              </article>
            ))}
            {data.trends.performance.map((item) => (
              <article key={`performance-${item.date}`}>
                <span>{item.date} reviews</span>
                <small>
                  {item.completedReviews} completed · {item.ratedReviews} rated · average {item.averageRating ?? '—'}
                </small>
              </article>
            ))}
            {!data.trends.engagement.length && !data.trends.performance.length && (
              <Empty label="No protected engagement or completed review trend in range" />
            )}
          </div>
        </section>
      )}
    </div>
  );
}

export function ActivitySection({ data, title }: { data: InsightsSummary; title: string }) {
  return (
    <div className="insights-layout workforce-activity-grid">
      <section className="security-card">
        <header>
          <span>
            <ShieldCheck size={20} />
          </span>
          <div>
            <h3>{title}</h3>
            <p>Traceable changes from the audit ledger</p>
          </div>
        </header>
        {data.audit.length ? (
          <DataTable label="Governed activity">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {data.audit.map((item) => (
                  <tr key={item.id}>
                    <td>{formatStatus(item.action)}</td>
                    <td>{formatStatus(item.resourceType)}</td>
                    <td>{formatDateTime(item.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTable>
        ) : (
          <Empty label="No governed activity in this scope" />
        )}
      </section>
    </div>
  );
}
