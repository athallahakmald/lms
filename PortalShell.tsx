import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Ticket,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { NavViewId, RoleCode } from '../types/portal';

interface PortalShellProps {
  activeView: NavViewId;
  onNavigate: (view: NavViewId) => void;
  children: React.ReactNode;
}

interface NavGroup {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  view?: NavViewId;
  allowedRoles?: RoleCode[];
  items?: Array<{
    id: NavViewId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    allowedRoles?: RoleCode[];
  }>;
}

const NAV_STRUCTURE: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    view: 'overview',
  },
  {
    id: 'lms',
    label: 'Learning Management',
    icon: GraduationCap,
    items: [
      { id: 'lms-courses', label: 'Courses', icon: BookOpen },
      { id: 'lms-paths', label: 'Learning Paths', icon: Compass },
      { id: 'lms-assessments', label: 'Assessments', icon: Award },
      { id: 'lms-assistant', label: 'Learning Assistant', icon: Bot },
    ],
  },
  {
    id: 'analytics',
    label: 'Workforce Analytics',
    icon: BarChart3,
    allowedRoles: ['SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'],
    items: [
      { id: 'analytics-executive', label: 'Executive Dashboard', icon: Activity },
      { id: 'analytics-performance', label: 'Learning Performance', icon: TrendingUp },
      { id: 'analytics-competencies', label: 'Competency Mapping', icon: UserCheck },
      { id: 'analytics-gaps', label: 'Skills Gap Analysis', icon: Sparkles },
      { id: 'analytics-insights', label: 'Workforce Insights', icon: FileText },
    ],
  },
  {
    id: 'support',
    label: 'Customer Services',
    icon: Headphones,
    items: [
      { id: 'support-chat', label: 'AI Support Chat', icon: LifeBuoy },
      { id: 'support-kb', label: 'Knowledge Base', icon: BookOpen },
      { id: 'support-tickets', label: 'Support Tickets', icon: Ticket },
    ],
  },
  {
    id: 'employees',
    label: 'Employee Management',
    icon: Users,
    view: 'employees',
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: FileSpreadsheet,
    view: 'reports',
    allowedRoles: ['SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    allowedRoles: ['SUPER_ADMIN', 'ORG_ADMIN'],
    items: [
      { id: 'settings-org', label: 'Organization Settings', icon: Building2 },
      { id: 'settings-users', label: 'User Management', icon: Users },
      { id: 'settings-roles', label: 'Role & Permissions', icon: Shield },
      { id: 'settings-ai', label: 'AI Configuration', icon: Sliders },
    ],
  },
];

const VIEW_LABELS: Record<NavViewId, { section: string; page: string }> = {
  overview: { section: 'Overview', page: 'Learning & Workforce Overview' },
  'lms-courses': { section: 'Learning Management', page: 'Courses' },
  'lms-paths': { section: 'Learning Management', page: 'Learning Paths' },
  'lms-assessments': { section: 'Learning Management', page: 'Assessments' },
  'lms-assistant': { section: 'Learning Management', page: 'AI Learning Assistant' },
  'analytics-executive': { section: 'Workforce Analytics', page: 'Executive Dashboard' },
  'analytics-performance': { section: 'Workforce Analytics', page: 'Learning Performance' },
  'analytics-competencies': { section: 'Workforce Analytics', page: 'Competency Mapping' },
  'analytics-gaps': { section: 'Workforce Analytics', page: 'Skills Gap Analysis' },
  'analytics-insights': { section: 'Workforce Analytics', page: 'Workforce Insights' },
  'support-chat': { section: 'Customer Services', page: 'AI Support Chat' },
  'support-kb': { section: 'Customer Services', page: 'Knowledge Base' },
  'support-tickets': { section: 'Customer Services', page: 'Support Tickets' },
  employees: { section: 'Directory', page: 'Employee Management' },
  reports: { section: 'Reporting', page: 'Reports & Export' },
  'settings-org': { section: 'Settings', page: 'Organization Settings' },
  'settings-users': { section: 'Settings', page: 'User Management' },
  'settings-roles': { section: 'Settings', page: 'Role & Permissions' },
  'settings-ai': { section: 'Settings', page: 'AI Configuration' },
};

const ROLE_LABELS: Record<RoleCode, string> = {
  SUPER_ADMIN: 'Super Admin',
  ORG_ADMIN: 'Org Admin / L&D',
  TRAINER: 'Trainer',
  LEARNER: 'Learner',
  SUPPORT_AGENT: 'Support Agent',
};

export const PortalShell: React.FC<PortalShellProps> = ({
  activeView,
  onNavigate,
  children,
}) => {
  const {
    portalUser,
    organization,
    notifications,
    isDemoMode,
    switchRole,
    logout,
    apiFetch,
    showToast,
    toastMessage,
  } = useAuth();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    lms: true,
    analytics: true,
    support: true,
    settings: false,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    courses: Array<{ id: number; title: string; category: string }>;
    employees: Array<{ id: number; fullName: string; employeeCode: string }>;
    tickets: Array<{ id: number; ticketCode: string; subject: string }>;
    kb: Array<{ id: number; title: string; category: string }>;
  } | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const currentRole = portalUser?.activeRole ?? 'LEARNER';

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<typeof searchResults>(`/api/search?q=${encodeURIComponent(q)}`);
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [apiFetch, searchQuery]);

  const handleDemoReset = async () => {
    setResetting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/demo/reset', { method: 'POST' });
      showToast(res.message);
      onNavigate('overview');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Demo reset failed.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const visibleGroups = NAV_STRUCTURE.filter(
    (g) => !g.allowedRoles || g.allowedRoles.includes(currentRole)
  );

  const breadcrumb = VIEW_LABELS[activeView] || VIEW_LABELS.overview;

  const renderSidebarNav = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
      {visibleGroups.map((group) => {
        const GroupIcon = group.icon;
        if (group.view) {
          const isActive = activeView === group.view;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => {
                onNavigate(group.view!);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <GroupIcon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{group.label}</span>}
            </button>
          );
        }

        const isOpen = expandedGroups[group.id];
        const hasActiveChild = group.items?.some((item) => item.id === activeView);

        return (
          <div key={group.id} className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                if (collapsed && group.items?.[0]) {
                  onNavigate(group.items[0].id);
                } else {
                  toggleGroup(group.id);
                }
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                hasActiveChild
                  ? 'text-white bg-slate-800/80'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <GroupIcon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{group.label}</span>}
              </div>
              {!collapsed &&
                (isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ))}
            </button>

            {!collapsed && isOpen && group.items && (
              <div className="pl-4 space-y-0.5">
                {group.items
                  .filter((i) => !i.allowedRoles || i.allowedRoles.includes(currentRole))
                  .map((item) => {
                    const ItemIcon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigate(item.id);
                          setMobileOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                        }`}
                      >
                        <ItemIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-slate-900 text-white border-r border-slate-800 transition-all duration-150 shrink-0 ${
          collapsed ? 'w-[68px]' : 'w-[260px]'
        }`}
      >
        <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between">
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded bg-blue-600 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-white" />
              </div>
              <span className="font-display text-sm font-semibold tracking-tight truncate">
                Meridian Portal
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {renderSidebarNav()}

        {!collapsed && (
          <div className="p-3 border-t border-slate-800 text-xs text-slate-400 space-y-2">
            <div className="font-medium text-slate-300 truncate">
              {organization?.name || 'Meridian Global Holdings'}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span>{isDemoMode ? 'MODE: DEMO DATA' : 'MODE: LIVE CLOUD'}</span>
              <span>{ROLE_LABELS[currentRole]}</span>
            </div>
            {(currentRole === 'SUPER_ADMIN' || currentRole === 'ORG_ADMIN') && isDemoMode && (
              <button
                type="button"
                disabled={resetting}
                onClick={handleDemoReset}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{resetting ? 'Resetting...' : 'Reset Demo Data'}</span>
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 text-white flex flex-col h-full">
            <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-display text-sm font-semibold">Meridian Portal</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded hover:bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-md hover:bg-slate-100 text-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {breadcrumb.section}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{breadcrumb.page}</span>
              {isDemoMode && (
                <>
                  <span className="text-slate-300 hidden md:inline">·</span>
                  <span className="hidden md:inline text-xs font-mono font-medium text-amber-700 whitespace-nowrap">
                    DEMO DATA
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative hidden md:block w-64 lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search courses, staff, tickets..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-700 focus:bg-white"
              />
              {searchResults && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg p-2 z-50 max-h-80 overflow-y-auto space-y-2 text-xs">
                  {searchResults.courses.length === 0 &&
                  searchResults.employees.length === 0 &&
                  searchResults.tickets.length === 0 &&
                  searchResults.kb.length === 0 ? (
                    <div className="p-2 text-slate-500">No matching records found.</div>
                  ) : (
                    <>
                      {searchResults.courses.map((c) => (
                        <button
                          key={`sc-${c.id}`}
                          type="button"
                          onClick={() => {
                            onNavigate('lms-courses');
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-slate-900 truncate">{c.title}</span>
                          <span className="text-slate-400 ml-2 shrink-0">Course</span>
                        </button>
                      ))}
                      {searchResults.employees.map((e) => (
                        <button
                          key={`se-${e.id}`}
                          type="button"
                          onClick={() => {
                            onNavigate('employees');
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-slate-900 truncate">{e.fullName}</span>
                          <span className="font-mono text-slate-400 ml-2 shrink-0">{e.employeeCode}</span>
                        </button>
                      ))}
                      {searchResults.tickets.map((t) => (
                        <button
                          key={`st-${t.id}`}
                          type="button"
                          onClick={() => {
                            onNavigate('support-tickets');
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-slate-900 truncate">{t.subject}</span>
                          <span className="font-mono text-slate-400 ml-2 shrink-0">{t.ticketCode}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-700 text-white text-[10px] font-mono flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-80 bg-white border border-slate-200 rounded-lg shadow-lg p-3 z-50 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">Notifications</span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {notifications.length} active
                    </span>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">No pending alerts.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onNavigate(n.targetView);
                          setNotifOpen(false);
                        }}
                        className="w-full text-left p-2 rounded hover:bg-slate-50 space-y-0.5 cursor-pointer"
                      >
                        <div className="text-[11px] font-medium text-blue-700">{n.category}</div>
                        <div className="text-xs text-slate-800 leading-snug">{n.title}</div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* User Profile & Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-md border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <img
                  src="/src/assets/images/avatar_executive_user_1796406027518.jpg"
                  alt={portalUser?.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded object-cover"
                />
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-semibold text-slate-900 max-w-[140px] truncate">
                    {portalUser?.displayName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {ROLE_LABELS[currentRole]}
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-lg shadow-lg p-3 z-50 space-y-3">
                  <div className="border-b border-slate-100 pb-2">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {portalUser?.displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {portalUser?.email}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-slate-500">
                      Switch Workspace Role
                    </div>
                    {(Object.keys(ROLE_LABELS) as RoleCode[]).map((rc) => (
                      <button
                        key={rc}
                        type="button"
                        onClick={() => {
                          switchRole(rc);
                          setProfileOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center justify-between cursor-pointer ${
                          currentRole === rc
                            ? 'bg-blue-50 text-blue-800 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{ROLE_LABELS[rc]}</span>
                        {currentRole === rc && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-medium text-red-700 hover:bg-red-50 border-t border-slate-100 pt-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Viewport Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {children}
        </main>

        {/* Quiet Enterprise Compliance Footer */}
        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            AI insights, draft feedback, and workforce recommendations are decision-support tools
            only and require human review.
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            Meridian Enterprise Portal · Tenant #{portalUser?.organizationId}
          </span>
        </footer>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg border text-xs font-medium shadow-lg ${
            toastMessage.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toastMessage.text}
        </div>
      )}
    </div>
  );
};
