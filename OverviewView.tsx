import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Headphones,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { NavViewId } from '../types/portal';

interface OverviewResponse {
  learningDashboard: {
    totalAssigned: number;
    inProgressCount: number;
    completedCount: number;
    pendingAssessmentsCount: number;
    overallProgressPercent: number;
    myEnrollments: Array<{
      enrollmentId: number;
      courseId: number;
      courseTitle: string;
      category: string;
      instructorName: string;
      durationMinutes: number;
      status: string;
      dueDate: string;
      progressPercent: number;
      hoursSpent: number;
      lastAccessedAt: string;
    }>;
    upcomingSchedules: Array<{
      courseId: number;
      title: string;
      category: string;
      instructorName: string;
      nextSessionDate: string;
      durationMinutes: number;
    }>;
    recentActivity: Array<{
      enrollmentId: number;
      courseId: number;
      courseTitle: string;
      status: string;
      progressPercent: number;
      lastAccessedAt: string;
    }>;
  };
  orgSnapshot: {
    totalEmployees: number;
    totalActiveLearners: number;
    totalTrainingPrograms: number;
    trainingCompletionRate: number;
    averageAssessmentScore: number;
    totalLearningHours: number;
    competencyCoverage: number;
    employeesWithSkillsGaps: number;
  } | null;
  recentTickets: Array<{
    id: number;
    ticketCode: string;
    subject: string;
    category: string;
    priority: string;
    status: string;
  }>;
}

export const OverviewView: React.FC<{ onNavigate: (v: NavViewId) => void }> = ({ onNavigate }) => {
  const { apiFetch, portalUser, isDemoMode } = useAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<OverviewResponse>('/api/overview')
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, portalUser?.activeRole]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {error || 'Unable to load dashboard data.'}
      </div>
    );
  }

  const ld = data.learningDashboard;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">
            {portalUser?.organizationName} · Role: {portalUser?.activeRole.replace('_', ' ')}
            {isDemoMode ? ' · DEMO DATA' : ''}
          </div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Welcome back, {portalUser?.displayName}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Track assigned training milestones, review workforce capability readiness, or get
            grounded assistance from the corporate knowledge base.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('lms-assistant')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Bot className="w-4 h-4 text-blue-700" />
            <span>AI Learning Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('support-chat')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-sm font-medium text-white whitespace-nowrap cursor-pointer"
          >
            <Headphones className="w-4 h-4 text-blue-400" />
            <span>Support Center</span>
          </button>
        </div>
      </div>

      {/* Personal Learning Dashboard KPIs */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            My Learning Dashboard
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('lms-courses')}
            className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open Course Catalog</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500 font-medium">Assigned Courses</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {ld.totalAssigned}
            </div>
            <div className="mt-1 text-xs text-slate-500">Active enrollments</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500 font-medium">Courses In Progress</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {ld.inProgressCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Currently active</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500 font-medium">Completed Courses</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {ld.completedCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Requirements met</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500 font-medium">Pending Assessments</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
              {ld.pendingAssessmentsCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Awaiting completion</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500 font-medium">Learning Progress</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {ld.overallProgressPercent}%
            </div>
            <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-700 rounded-full"
                style={{ width: `${ld.overallProgressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Organization Snapshot for Admins & Trainers */}
      {data.orgSnapshot && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Enterprise Workforce Telemetry Snapshot
              </h2>
              <p className="text-xs text-slate-500">
                Deterministic aggregations across {data.orgSnapshot.totalEmployees.toLocaleString()}{' '}
                employees
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics-executive')}
              className="px-3 py-1.5 rounded-md border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-blue-700" />
              <span>Full Analytics Suite</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Training Completion Rate</div>
              <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.orgSnapshot.trainingCompletionRate}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Avg Assessment Score</div>
              <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.orgSnapshot.averageAssessmentScore}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Competency Coverage</div>
              <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.orgSnapshot.competencyCoverage}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Employees with Skills Gaps</div>
              <div className="font-mono text-xl font-semibold text-amber-700 tabular-nums mt-1">
                {data.orgSnapshot.employeesWithSkillsGaps.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Two-Column Split: Upcoming Training Schedules + Recent Learning Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-700" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Upcoming Training Schedules
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('lms-courses')}
              className="text-xs text-blue-700 hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {ld.upcomingSchedules.map((item) => (
              <div key={item.courseId} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{item.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {item.category} · {item.instructorName}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono text-slate-800 tabular-nums">
                    {item.nextSessionDate}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {item.durationMinutes} min
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-700" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Recent Learning Activity
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('lms-assessments')}
              className="text-xs text-blue-700 hover:underline cursor-pointer"
            >
              Assessments
            </button>
          </div>

          {ld.recentActivity.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No recent course activity recorded yet. Open Courses to begin learning.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ld.recentActivity.map((act) => (
                <div key={act.enrollmentId} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {act.courseTitle}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      {act.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Clock className="w-3.5 h-3.5" /> {act.status}
                        </span>
                      )}
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(act.lastAccessedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="font-mono text-sm font-semibold text-slate-800 tabular-nums shrink-0">
                    {act.progressPercent}%
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Support Tickets Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Recent Platform Support Tickets
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('support-tickets')}
            className="text-xs text-blue-700 hover:underline cursor-pointer"
          >
            Manage Tickets
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Ticket</th>
                <th className="py-2 pr-4 font-medium">Subject</th>
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 pr-4 font-medium">Priority</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentTickets.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-4 font-mono font-medium text-slate-900">
                    {t.ticketCode}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-800">{t.subject}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{t.category}</td>
                  <td className="py-2.5 pr-4 font-medium text-slate-800">{t.priority}</td>
                  <td className="py-2.5 font-medium text-blue-700">{t.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
