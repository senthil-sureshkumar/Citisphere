'use client';

import { plural } from '../shared/format';
import { Trash2 } from 'lucide-react';
import { AppButton, DataTable, EmptyState, StatusBadge } from '../../ui-foundation';
import type { Template } from './types';

export function TemplatesTable({
  templates,
  onToggle,
  onDelete,
}: {
  templates: Template[];
  onToggle: (template: Template) => void;
  onDelete: (template: Template) => void;
}) {
  return (
    <DataTable
      label="Templates"
      empty={
        templates.length ? undefined : (
          <EmptyState
            title="No reusable templates"
            description="Create a clear checklist for this lifecycle."
            compact
          />
        )
      }
    >
      <table>
        <thead>
          <tr>
            <th>Template</th>
            <th>Tasks</th>
            <th>In use</th>
            <th>Status</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {templates.map((template) => (
            <tr key={template.id}>
              <td>
                <strong>{template.name}</strong>
                <small>{template.code}</small>
                <details className="lifecycle-task-list">
                  <summary>View {template.tasks.length} tasks</summary>
                  <ol>
                    {template.tasks.map((task) => (
                      <li key={task.id}>
                        <b>{task.offsetDays > 0 ? `+${task.offsetDays}` : task.offsetDays}d</b> {task.title}
                      </li>
                    ))}
                  </ol>
                </details>
              </td>
              <td>{template.tasks.length}</td>
              <td>{plural(template._count?.plans ?? 0, 'plan')}</td>
              <td>
                <StatusBadge status={template.active ? 'ACTIVE' : 'INACTIVE'} />
              </td>
              <td className="lifecycle-actions">
                <AppButton variant="secondary" onClick={() => onToggle(template)}>
                  {template.active ? 'Deactivate' : 'Activate'}
                </AppButton>
                <AppButton variant="icon" aria-label={`Delete ${template.name}`} onClick={() => onDelete(template)}>
                  <Trash2 size={15} />
                </AppButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </DataTable>
  );
}
