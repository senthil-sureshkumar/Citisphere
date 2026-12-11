'use client';

import type { RefObject } from 'react';
import { BriefcaseBusiness, LogOut, Sparkles, UserCircle, X, type LucideIcon } from 'lucide-react';

export type WorkspaceRole = 'Employee' | 'HR' | 'Executive';
export type WorkspaceLens = 'personal' | 'role';
export type WorkspaceNavGroup = { label: string; items: string[] };

type SidebarProfile = { initials: string; name: string; position: string };
type SidebarBranding = { name: string };

function WorkspaceBrand() {
  return (
    <span className="brand">
      <i className="brand-mark" aria-hidden="true" />
      <b>
        Citi<span>Sphere</span>
      </b>
    </span>
  );
}

export function WorkspaceSidebar({
  role,
  profile,
  branding,
  workspaceLens,
  groups,
  active,
  unreadCount,
  menuOpen,
  isMobile,
  navigationRef,
  icons,
  onClose,
  onOpen,
  onPersonalWorkspace,
  onRoleWorkspace,
  onLeave,
}: {
  role: WorkspaceRole;
  profile: SidebarProfile;
  branding: SidebarBranding;
  workspaceLens: WorkspaceLens;
  groups: WorkspaceNavGroup[];
  active: string;
  unreadCount: number;
  menuOpen: boolean;
  isMobile: boolean;
  navigationRef: RefObject<HTMLElement | null>;
  icons: Record<string, LucideIcon>;
  onClose: () => void;
  onOpen: (view: string) => void;
  onPersonalWorkspace: () => void;
  onRoleWorkspace: () => void;
  onLeave: () => void;
}) {
  return (
    <aside
      ref={navigationRef}
      className={`workspace-nav ${menuOpen ? 'open' : ''}`}
      aria-label="Workspace navigation"
      inert={isMobile && !menuOpen ? true : undefined}
    >
      <div className="workspace-logo">
        <WorkspaceBrand />
        <button aria-label="Close navigation" onClick={onClose}>
          <X size={22} />
        </button>
      </div>
      <div className="role-identity">
        <span>{profile.initials}</span>
        <div>
          <small>{branding.name}</small>
          <b>{role}</b>
          <em>{profile.position}</em>
        </div>
      </div>
      <div className="workspace-switcher" aria-label="Workspace perspective">
        <small>Workspace</small>
        <div>
          <button className={workspaceLens === 'personal' ? 'active' : ''} onClick={onPersonalWorkspace}>
            <UserCircle size={16} />
            <span>My Workspace</span>
          </button>
          {role !== 'Employee' && (
            <button className={workspaceLens === 'role' ? 'active' : ''} onClick={onRoleWorkspace}>
              <BriefcaseBusiness size={16} />
              <span>{role === 'HR' ? 'HR Workspace' : 'Executive Workspace'}</span>
            </button>
          )}
        </div>
      </div>
      <div className="role-nav primary-role-nav" key={workspaceLens}>
        {groups.map((group) => (
          <section className="workspace-nav-group" key={group.label} aria-label={group.label}>
            <small className="nav-kicker">{group.label}</small>
            <nav>
              {group.items.map((item) => {
                const Icon = icons[item] || Sparkles;
                const selected = active === item;
                return (
                  <button
                    key={item}
                    className={selected ? 'active' : ''}
                    aria-current={selected ? 'page' : undefined}
                    onClick={() => onOpen(item)}
                  >
                    <span>
                      <Icon size={18} />
                    </span>
                    {item}
                    {item === 'Requests & Activity' && unreadCount > 0 && <b className="nav-count">{unreadCount}</b>}
                  </button>
                );
              })}
            </nav>
          </section>
        ))}
      </div>
      <div className="workspace-user">
        <span>{profile.initials}</span>
        <div>
          <b>{profile.name}</b>
          <small>{profile.position}</small>
        </div>
        <button aria-label="Sign out" onClick={onLeave}>
          <LogOut size={18} />
        </button>
      </div>
    </aside>
  );
}
