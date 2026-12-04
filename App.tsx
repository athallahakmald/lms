import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SignInView } from './components/SignInView';
import { PortalShell } from './components/PortalShell';
import { OverviewView } from './components/OverviewView';
import { LmsCoursesView } from './components/LmsCoursesView';
import { LmsLearningPathsView } from './components/LmsLearningPathsView';
import { LmsAssessmentsView } from './components/LmsAssessmentsView';
import { LmsAssistantView } from './components/LmsAssistantView';
import { AnalyticsViews } from './components/AnalyticsViews';
import { SupportViews } from './components/SupportViews';
import { EmployeesView } from './components/EmployeesView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import type { NavViewId } from './types/portal';

const PortalRouter: React.FC = () => {
  const { portalUser, loading } = useAuth();
  const [activeView, setActiveView] = useState<NavViewId>('overview');

  const role = portalUser?.activeRole;

  useEffect(() => {
    if (!role) return;
    if (
      activeView.startsWith('analytics-') &&
      role !== 'SUPER_ADMIN' &&
      role !== 'ORG_ADMIN' &&
      role !== 'TRAINER'
    ) {
      setActiveView('overview');
    }
    if (
      activeView === 'reports' &&
      role !== 'SUPER_ADMIN' &&
      role !== 'ORG_ADMIN' &&
      role !== 'TRAINER'
    ) {
      setActiveView('overview');
    }
    if (
      activeView.startsWith('settings-') &&
      role !== 'SUPER_ADMIN' &&
      role !== 'ORG_ADMIN'
    ) {
      setActiveView('overview');
    }
  }, [activeView, role]);

  if (loading && !portalUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">
          Initializing Meridian Enterprise Portal...
        </div>
      </div>
    );
  }

  if (!portalUser) {
    return <SignInView />;
  }

  return (
    <PortalShell activeView={activeView} onNavigate={setActiveView}>
      {activeView === 'overview' && <OverviewView onNavigate={setActiveView} />}
      {activeView === 'lms-courses' && <LmsCoursesView />}
      {activeView === 'lms-paths' && <LmsLearningPathsView />}
      {activeView === 'lms-assessments' && <LmsAssessmentsView />}
      {activeView === 'lms-assistant' && <LmsAssistantView />}
      {activeView.startsWith('analytics-') && (
        <AnalyticsViews activeView={activeView} onNavigate={setActiveView} />
      )}
      {activeView.startsWith('support-') && (
        <SupportViews activeView={activeView} onNavigate={setActiveView} />
      )}
      {activeView === 'employees' && <EmployeesView />}
      {activeView === 'reports' && <ReportsView />}
      {activeView.startsWith('settings-') && (
        <SettingsView activeView={activeView} onNavigate={setActiveView} />
      )}
    </PortalShell>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <PortalRouter />
    </AuthProvider>
  );
}
