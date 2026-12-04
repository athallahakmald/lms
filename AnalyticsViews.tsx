import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bot, Plus, Send, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { NavViewId } from '../types/portal';

interface AnalyticsPayload {
  kpis: {
    totalEmployees: number;
    totalActiveLearners: number;
    totalTrainingPrograms: number;
    trainingCompletionRate: number;
    averageAssessmentScore: number;
    totalLearningHours: number;
    competencyCoverage: number;
    employeesWithSkillsGaps: number;
  };
  monthlyTrends: Array<{
    month: string;
    participants: number;
    completions: number;
    inProgress: number;
    learningHours: number;
  }>;
  departmentPerformance: Array<{
    departmentId: number;
    departmentName: string;
    departmentCode: string;
    employeeCount: number;
    enrollments: number;
    completionRate: number;
    learningHours: number;
    avgAssessmentScore: number;
    avgCompetencyGap: number;
  }>;
  scoreBuckets: Array<{ range: string; count: number }>;
  coursePerformance: Array<{
    courseId: number;
    title: string;
    category: string;
    enrollments: number;
    completedCount: number;
    completionRate: number;
    avgAssessmentScore: number | null;
    prePostSampleSize: number;
    avgPreTest: number | null;
    avgPostTest: number | null;
    learningImprovement: number | null;
  }>;
  effectiveness: {
    overallSampleSize: number;
    avgPreTest: number | null;
    avgPostTest: number | null;
    avgImprovement: number | null;
    byCourse: AnalyticsPayload['coursePerformance'];
    byDepartment: Array<{
      departmentId: number;
      departmentName: string;
      sampleSize: number;
      avgPreTest: number | null;
      avgPostTest: number | null;
      learningImprovement: number | null;
    }>;
  };
  competencyMapping: Array<{
    competencyId: number;
    name: string;
    category: string;
    requiredLevel: number;
    avgCurrentLevel: number;
    targetScore: number;
    actualScore: number;
    competencyGap: number;
    coveragePercent: number;
    assessedEmployees: number;
    primaryAffectedDepartment: string;
    recommendedCourses: Array<{ id: number; title: string }>;
  }>;
  skillsGaps: AnalyticsPayload['competencyMapping'];
  employeeGroupGaps: Array<{
    employmentGroup: string;
    employeeCount: number;
    avgCompetencyGap: number;
    completionRate: number;
  }>;
  workforceCapability: {
    certifiedEmployees: number;
    certificationRate: number;
    avgExperienceYears: number;
    attendanceSummary: { attended: number; partial: number; absent: number };
    topPriorityDepartments: AnalyticsPayload['departmentPerformance'];
  };
  filtersApplied: {
    departments: Array<{ id: number; name: string; code: string }>;
    positions: Array<{ id: number; title: string; departmentId: number }>;
    courses: Array<{ id: number; title: string; category: string }>;
    employmentGroups: string[];
  };
}

export const AnalyticsViews: React.FC<{
  activeView: NavViewId;
  onNavigate: (v: NavViewId) => void;
}> = ({ activeView, onNavigate }) => {
  const { apiFetch, portalUser, showToast } = useAuth();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    departmentId: '',
    jobPositionId: '',
    courseId: '',
    employmentGroup: 'All',
    dateFrom: '2026-07-01',
    dateTo: '2026-12-31',
  });

  // AI Analytics Assistant state
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Add Competency modal
  const [showCompModal, setShowCompModal] = useState(false);
  const [newComp, setNewComp] = useState({
    name: '',
    category: 'Leadership & Strategy',
    description: '',
  });

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filters.departmentId) qs.set('departmentId', filters.departmentId);
      if (filters.jobPositionId) qs.set('jobPositionId', filters.jobPositionId);
      if (filters.courseId) qs.set('courseId', filters.courseId);
      if (filters.employmentGroup && filters.employmentGroup !== 'All') {
        qs.set('employmentGroup', filters.employmentGroup);
      }
      if (filters.dateFrom) qs.set('dateFrom', filters.dateFrom);
      if (filters.dateTo) qs.set('dateTo', filters.dateTo);

      const res = await apiFetch<AnalyticsPayload>(`/api/analytics/dashboard?${qs.toString()}`);
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load analytics.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, filters, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const askAnalyticsAi = async (questionText: string) => {
    if (!questionText.trim() || aiLoading) return;
    setAiQuestion(questionText);
    setAiLoading(true);
    try {
      const res = await apiFetch<{ answer: string }>('/api/ai/analytics-query', {
        method: 'POST',
        body: JSON.stringify({
          question: questionText.trim(),
          filters: {
            departmentId: filters.departmentId ? Number(filters.departmentId) : null,
            jobPositionId: filters.jobPositionId ? Number(filters.jobPositionId) : null,
            courseId: filters.courseId ? Number(filters.courseId) : null,
            employmentGroup: filters.employmentGroup,
          },
        }),
      });
      setAiAnswer(res.answer);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI Analytics query failed.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddCompetency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/competencies', {
        method: 'POST',
        body: JSON.stringify(newComp),
      });
      showToast('Competency added to organization framework.');
      setShowCompModal(false);
      setNewComp({ name: '', category: 'Leadership & Strategy', description: '' });
      loadAnalytics();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add competency.', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
        <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!data) return null;

  const canManageCompetencies =
    portalUser?.activeRole === 'SUPER_ADMIN' || portalUser?.activeRole === 'ORG_ADMIN';

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs & Global Analytics Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-semibold text-slate-900">
              Workforce Analytics &amp; Competency Intelligence
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              All numerical KPIs are computed deterministically from database records · Gemini AI
              provides grounded narrative interpretation only
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                { id: 'analytics-executive', label: 'Executive' },
                { id: 'analytics-performance', label: 'Performance' },
                { id: 'analytics-competencies', label: 'Competencies' },
                { id: 'analytics-gaps', label: 'Skills Gaps' },
                { id: 'analytics-insights', label: 'Insights & AI' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onNavigate(t.id)}
                className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeView === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Department</label>
            <select
              value={filters.departmentId}
              onChange={(e) =>
                setFilters({ ...filters, departmentId: e.target.value, jobPositionId: '' })
              }
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Departments</option>
              {data.filtersApplied.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Job Position</label>
            <select
              value={filters.jobPositionId}
              onChange={(e) => setFilters({ ...filters, jobPositionId: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Positions</option>
              {data.filtersApplied.positions
                .filter(
                  (p) => !filters.departmentId || p.departmentId === Number(filters.departmentId)
                )
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Training Program</label>
            <select
              value={filters.courseId}
              onChange={(e) => setFilters({ ...filters, courseId: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Programs</option>
              {data.filtersApplied.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Employee Group</label>
            <select
              value={filters.employmentGroup}
              onChange={(e) => setFilters({ ...filters, employmentGroup: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              {data.filtersApplied.employmentGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 7.1 EXECUTIVE DASHBOARD */}
      {activeView === 'analytics-executive' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Employees', value: data.kpis.totalEmployees.toLocaleString() },
              { label: 'Total Active Learners', value: data.kpis.totalActiveLearners.toLocaleString() },
              { label: 'Total Training Programs', value: data.kpis.totalTrainingPrograms.toLocaleString() },
              { label: 'Training Completion Rate', value: `${data.kpis.trainingCompletionRate}%` },
              { label: 'Average Assessment Score', value: `${data.kpis.averageAssessmentScore}%` },
              { label: 'Total Learning Hours', value: `${data.kpis.totalLearningHours.toLocaleString()} hrs` },
              { label: 'Competency Coverage', value: `${data.kpis.competencyCoverage}%` },
              { label: 'Employees with Skills Gaps', value: data.kpis.employeesWithSkillsGaps.toLocaleString() },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500 font-medium">{kpi.label}</div>
                <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">
                Completion Rate &amp; Competency Gap by Department
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="departmentCode" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="completionRate" name="Completion %" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avgCompetencyGap" name="Avg Gap (pts)" fill="#d97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">
                Monthly Learning Participation &amp; Completions
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="participants"
                      name="Active Participants"
                      stroke="#0f172a"
                      fill="#cbd5e1"
                    />
                    <Area
                      type="monotone"
                      dataKey="completions"
                      name="Completions"
                      stroke="#1d4ed8"
                      fill="#bfdbfe"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7.2 & 7.5 LEARNING PERFORMANCE & TRAINING EFFECTIVENESS */}
      {activeView === 'analytics-performance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">
                Assessment Score Distribution
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.scoreBuckets}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Evaluations" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">
                Learning Hours by Department
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="departmentName" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="learningHours" name="Total Hours" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 7.5 Training Effectiveness */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Training Effectiveness (Pre-Test vs. Post-Test Improvement)
                </h2>
                <p className="text-xs text-slate-500">
                  Formula: Learning Improvement = Post-test Score − Pre-test Score. Courses lacking
                  paired pre/post records honestly report &quot;Insufficient Data&quot;.
                </p>
              </div>

              <div className="flex items-center gap-6 text-xs">
                <div>
                  <span className="text-slate-500">Avg Pre-Test: </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {data.effectiveness.avgPreTest !== null
                      ? `${data.effectiveness.avgPreTest}%`
                      : 'Insufficient Data'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Avg Post-Test: </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {data.effectiveness.avgPostTest !== null
                      ? `${data.effectiveness.avgPostTest}%`
                      : 'Insufficient Data'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Avg Improvement: </span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {data.effectiveness.avgImprovement !== null
                      ? `+${data.effectiveness.avgImprovement} pts`
                      : 'Insufficient Data'}
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-3 font-medium">Training Program</th>
                    <th className="py-2.5 px-3 font-medium text-right">Enrollments</th>
                    <th className="py-2.5 px-3 font-medium text-right">Completion %</th>
                    <th className="py-2.5 px-3 font-medium text-right">Avg Assessment</th>
                    <th className="py-2.5 px-3 font-medium text-right">Pre-Test</th>
                    <th className="py-2.5 px-3 font-medium text-right">Post-Test</th>
                    <th className="py-2.5 px-3 font-medium text-right">Learning Improvement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.coursePerformance.map((c) => (
                    <tr key={c.courseId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-medium text-slate-900">{c.title}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.enrollments}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.completionRate}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.avgAssessmentScore !== null ? `${c.avgAssessmentScore}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.avgPreTest !== null ? `${c.avgPreTest}%` : 'Insufficient Data'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.avgPostTest !== null ? `${c.avgPostTest}%` : 'Insufficient Data'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                        {c.learningImprovement !== null ? (
                          <span className="text-emerald-700">+{c.learningImprovement} pts</span>
                        ) : (
                          <span className="text-slate-400 font-normal">Insufficient Data</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              Evidence Notice: Pre/post-test score gains measure knowledge retention during training
              and do not independently establish causal job performance change without operational
              performance reviews.
            </div>
          </div>
        </div>
      )}

      {/* 7.3 COMPETENCY MAPPING */}
      {activeView === 'analytics-competencies' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Enterprise Competency Framework &amp; Proficiency Matrix
              </h2>
              <p className="text-xs text-slate-500">
                Measured across 8 competency categories and mapped to job role proficiency baselines
              </p>
            </div>
            {canManageCompetencies && (
              <button
                type="button"
                onClick={() => setShowCompModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Competency</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-3 font-medium">Competency</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium text-right">Required Lvl</th>
                  <th className="py-2.5 px-3 font-medium text-right">Current Lvl</th>
                  <th className="py-2.5 px-3 font-medium text-right">Target Score</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actual Score</th>
                  <th className="py-2.5 px-3 font-medium text-right">Coverage %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.competencyMapping.map((c) => (
                  <tr key={c.competencyId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-medium text-slate-900">{c.name}</td>
                    <td className="py-2.5 px-3 text-slate-600">{c.category}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      L{c.requiredLevel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      L{c.avgCurrentLevel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {c.targetScore}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {c.actualScore}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                      {c.coveragePercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7.4 SKILLS GAP ANALYSIS */}
      {activeView === 'analytics-gaps' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Deterministic Skills Gap Analysis (Target − Actual)
              </h2>
              <p className="text-xs text-slate-500">
                Measured gap scores are calculated from employee competency records; recommended
                courses represent advisory curriculum alignment.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-3 font-medium">Competency (Measured)</th>
                    <th className="py-2.5 px-3 font-medium">Most Affected Dept</th>
                    <th className="py-2.5 px-3 font-medium text-right">Target</th>
                    <th className="py-2.5 px-3 font-medium text-right">Actual</th>
                    <th className="py-2.5 px-3 font-medium text-right">Gap (Target − Actual)</th>
                    <th className="py-2.5 px-3 font-medium">Recommended Programs (Advisory)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.skillsGaps.map((g) => (
                    <tr key={g.competencyId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{g.name}</div>
                        <div className="text-[11px] text-slate-500">{g.category}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{g.primaryAffectedDepartment}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {g.targetScore}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {g.actualScore}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                        <span
                          className={
                            g.competencyGap >= 15
                              ? 'text-red-700'
                              : g.competencyGap >= 8
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }
                        >
                          {g.competencyGap > 0 ? `+${g.competencyGap}` : g.competencyGap} pts
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {g.recommendedCourses.length > 0
                          ? g.recommendedCourses.map((rc) => rc.title).join(' · ')
                          : 'General L&D Pathway'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Employee Groups Requiring Further Development
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.employeeGroupGaps.map((eg) => (
                <div key={eg.employmentGroup} className="border border-slate-200 rounded-md p-4">
                  <div className="text-xs font-semibold text-slate-900">{eg.employmentGroup}</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                    {eg.employeeCount.toLocaleString()} staff
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Avg Gap:</span>
                    <span className="font-mono font-semibold text-amber-700 tabular-nums">
                      {eg.avgCompetencyGap} pts
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Completion:</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {eg.completionRate}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7.6 & 7.7 WORKFORCE CAPABILITY INSIGHTS + AI ANALYTICS ASSISTANT */}
      {activeView === 'analytics-insights' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Workforce Capability Profile (Measured)
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="border border-slate-200 rounded p-3">
                  <div className="text-slate-500">Certified Employees</div>
                  <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-1">
                    {data.workforceCapability.certifiedEmployees.toLocaleString()} (
                    {data.workforceCapability.certificationRate}%)
                  </div>
                </div>
                <div className="border border-slate-200 rounded p-3">
                  <div className="text-slate-500">Avg Experience</div>
                  <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-1">
                    {data.workforceCapability.avgExperienceYears} yrs
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="text-xs font-semibold text-slate-800">
                  Priority Departments by Measured Competency Gap
                </div>
                {data.workforceCapability.topPriorityDepartments.map((d) => (
                  <div
                    key={d.departmentId}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                  >
                    <span className="text-slate-800 font-medium">{d.departmentName}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      Gap {d.avgCompetencyGap} pts · {d.completionRate}% done
                    </span>
                  </div>
                ))}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded p-3 flex items-start gap-2 text-[11px] text-slate-600">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Workforce allocation and L&amp;D priority recommendations are strictly advisory.
                  Never automatically assign, promote, or reject employees based solely on AI output.
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-blue-700" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  AI Workforce Analytics Assistant
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500">Grounded in Live SQL</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Which department has the lowest training completion rate?',
                'What are the most significant competency gaps?',
                'Which training programs have the highest completion rates?',
                'Which employee groups need additional training?',
                'What learning development priorities should management consider?',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askAnalyticsAi(q)}
                  className="text-left px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askAnalyticsAi(aiQuestion);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Ask an analytical question about your filtered workforce metrics..."
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
              <button
                type="submit"
                disabled={aiLoading || !aiQuestion.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{aiLoading ? 'Analyzing...' : 'Ask AI'}</span>
              </button>
            </form>

            <div className="flex-1 bg-slate-50 border border-slate-200 rounded-md p-4 text-xs text-slate-800 leading-relaxed whitespace-pre-line min-h-[260px] overflow-y-auto">
              {aiLoading ? (
                <div className="flex items-center gap-2 text-slate-500">
                  <Sparkles className="w-4 h-4 animate-spin text-blue-700" />
                  <span>Querying deterministic database metrics and synthesizing briefing...</span>
                </div>
              ) : aiAnswer ? (
                aiAnswer
              ) : (
                'Select one of the executive questions above or type your own query to receive a data-grounded narrative explanation.'
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Competency Modal */}
      {showCompModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleAddCompetency}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Add Framework Competency
              </h2>
              <button
                type="button"
                onClick={() => setShowCompModal(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Competency Name</label>
                <input
                  required
                  type="text"
                  value={newComp.name}
                  onChange={(e) => setNewComp({ ...newComp, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Category</label>
                <input
                  required
                  type="text"
                  value={newComp.category}
                  onChange={(e) => setNewComp({ ...newComp, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newComp.description}
                  onChange={(e) => setNewComp({ ...newComp, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCompModal(false)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium"
              >
                Save Competency
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
