import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, UserCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Department, JobPosition } from '../types/portal';

interface EmployeeRow {
  id: number;
  employeeCode: string;
  fullName: string;
  email: string;
  departmentName: string;
  jobTitle: string;
  employmentGroup: string;
  hireDate: string;
  status: string;
  experienceYears: number;
  certifications: string[];
}

interface EmployeeProfile {
  employee: EmployeeRow;
  totalLearningHours: number;
  assignedCourses: Array<{
    id: number;
    courseTitle: string;
    category: string;
    status: string;
    progressPercent: number;
    hoursSpent: number;
  }>;
  assessmentResults: Array<{
    id: number;
    courseTitle: string;
    score: number;
    passed: boolean;
    gradedBy: string;
    gradedAt: string;
  }>;
  competencies: Array<{
    id: number;
    name: string;
    category: string;
    currentLevel: number;
    actualScore: number;
    targetScore: number;
    gap: number;
  }>;
}

export const EmployeesView: React.FC = () => {
  const { apiFetch, portalUser, showToast } = useAuth();
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [deptId, setDeptId] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedProfile, setSelectedProfile] = useState<EmployeeProfile | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newEmp, setNewEmp] = useState({
    fullName: '',
    email: '',
    departmentId: 1,
    jobPositionId: 1,
    employmentGroup: 'Full-Time',
  });

  const canAdd =
    portalUser?.activeRole === 'SUPER_ADMIN' || portalUser?.activeRole === 'ORG_ADMIN';

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (search.trim()) qs.set('q', search.trim());
      if (deptId) qs.set('departmentId', deptId);

      const res = await apiFetch<{
        employees: EmployeeRow[];
        total: number;
        departments: Department[];
        positions: JobPosition[];
      }>(`/api/employees?${qs.toString()}`);

      setEmployees(res.employees);
      setTotal(res.total);
      setDepartments(res.departments);
      setPositions(res.positions);
      if (res.departments[0] && newEmp.departmentId === 1) {
        setNewEmp((prev) => ({
          ...prev,
          departmentId: res.departments[0].id,
          jobPositionId: res.positions[0]?.id ?? 1,
        }));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load employees.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, deptId, newEmp.departmentId, page, search, showToast]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openProfile = async (empId: number) => {
    try {
      const res = await apiFetch<EmployeeProfile>(`/api/employees/${empId}/profile`);
      setSelectedProfile(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load learning profile.', 'error');
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/employees', {
        method: 'POST',
        body: JSON.stringify(newEmp),
      });
      showToast('Employee record added.');
      setShowAddModal(false);
      setNewEmp({ ...newEmp, fullName: '', email: '' });
      loadEmployees();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add employee.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Employee Directory &amp; Learning Profiles
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {total.toLocaleString()} records accessible under current role permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, code, email..."
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <select
            value={deptId}
            onChange={(e) => {
              setDeptId(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          {canAdd && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Employee</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Employee Name</th>
                <th className="py-3 px-4 font-medium">Department</th>
                <th className="py-3 px-4 font-medium">Job Position</th>
                <th className="py-3 px-4 font-medium">Group</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading workforce directory...
                  </td>
                </tr>
              ) : (
                employees.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-700">{e.employeeCode}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{e.fullName}</div>
                      <div className="text-[11px] text-slate-500">{e.email}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{e.departmentName}</td>
                    <td className="py-2.5 px-4 text-slate-700">{e.jobTitle}</td>
                    <td className="py-2.5 px-4 text-slate-600">{e.employmentGroup}</td>
                    <td className="py-2.5 px-4 font-medium text-emerald-700">{e.status}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openProfile(e.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-100 text-xs font-medium cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-blue-700" />
                        <span>Learning Profile</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="font-mono tabular-nums">
            Page {page} · Showing {employees.length} of {total.toLocaleString()}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * 25 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Employee Learning Profile Drawer */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl p-6 space-y-6">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {selectedProfile.employee.employeeCode} ·{' '}
                  {selectedProfile.employee.departmentName}
                </div>
                <h2 className="font-display text-xl font-semibold text-slate-900 mt-1">
                  {selectedProfile.employee.fullName}
                </h2>
                <div className="text-xs text-slate-600 mt-0.5">
                  {selectedProfile.employee.jobTitle} · {selectedProfile.employee.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 border border-slate-200 rounded-lg p-4 text-xs">
              <div>
                <div className="text-slate-500">Total Learning Hours</div>
                <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-1">
                  {selectedProfile.totalLearningHours} hrs
                </div>
              </div>
              <div>
                <div className="text-slate-500">Experience</div>
                <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-1">
                  {selectedProfile.employee.experienceYears} yrs
                </div>
              </div>
              <div>
                <div className="text-slate-500">Certifications</div>
                <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-1">
                  {selectedProfile.employee.certifications.length}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Assigned Courses &amp; Completion History
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {selectedProfile.assignedCourses.map((c) => (
                  <div key={c.id} className="p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{c.courseTitle}</div>
                      <div className="text-slate-500">
                        {c.category} · {c.status}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-semibold text-slate-900">{c.progressPercent}%</div>
                      <div className="text-slate-500">{c.hoursSpent} hrs</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Assessment Results</h3>
              {selectedProfile.assessmentResults.length === 0 ? (
                <p className="text-xs text-slate-500">No completed assessments yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {selectedProfile.assessmentResults.map((r) => (
                    <div key={r.id} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-medium text-slate-900">{r.courseTitle}</div>
                        <div className="text-slate-500">Graded by {r.gradedBy}</div>
                      </div>
                      <div className="font-mono font-semibold tabular-nums">
                        <span className={r.passed ? 'text-emerald-700' : 'text-red-700'}>
                          {r.score}% ({r.passed ? 'Pass' : 'Fail'})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Competency Development Profile
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {selectedProfile.competencies.map((comp) => (
                  <div key={comp.id} className="p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{comp.name}</div>
                      <div className="text-slate-500">
                        {comp.category} · Level {comp.currentLevel}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div>
                        Actual {comp.actualScore} / Target {comp.targetScore}
                      </div>
                      <div className={comp.gap > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                        Gap: {comp.gap} pts
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleAddEmployee}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">Add Employee</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  type="text"
                  value={newEmp.fullName}
                  onChange={(e) => setNewEmp({ ...newEmp, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Corporate Email</label>
                <input
                  required
                  type="email"
                  value={newEmp.email}
                  onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Department</label>
                <select
                  value={newEmp.departmentId}
                  onChange={(e) => setNewEmp({ ...newEmp, departmentId: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Job Position</label>
                <select
                  value={newEmp.jobPositionId}
                  onChange={(e) => setNewEmp({ ...newEmp, jobPositionId: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  {positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium"
              >
                Create Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
