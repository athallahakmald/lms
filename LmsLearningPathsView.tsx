import React, { useCallback, useEffect, useState } from 'react';
import { Compass, Plus, CheckCircle2, Clock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Course, Department, JobPosition } from '../types/portal';

interface LearningPathItem {
  id: number;
  title: string;
  description: string;
  departmentName: string;
  positionTitle: string;
  competencyFocus: string;
  estimatedHours: number;
  completionPercent: number;
  courses: Array<{
    id: number;
    title: string;
    category: string;
    durationMinutes: number;
    progressPercent: number;
  }>;
}

export const LmsLearningPathsView: React.FC = () => {
  const { apiFetch, portalUser, showToast } = useAuth();
  const [paths, setPaths] = useState<LearningPathItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    targetDepartmentId: 0,
    targetJobPositionId: 0,
    competencyFocus: '',
    estimatedHours: 8,
    courseIds: [] as number[],
  });

  const canCreate =
    portalUser?.activeRole === 'SUPER_ADMIN' || portalUser?.activeRole === 'ORG_ADMIN';

  const loadPaths = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        learningPaths: LearningPathItem[];
        departments: Department[];
        positions: JobPosition[];
        courses: Course[];
      }>('/api/lms/learning-paths');
      setPaths(res.learningPaths);
      setDepartments(res.departments);
      setPositions(res.positions);
      setCourses(res.courses);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load learning paths.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadPaths();
  }, [loadPaths]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/lms/learning-paths', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          targetDepartmentId: form.targetDepartmentId || null,
          targetJobPositionId: form.targetJobPositionId || null,
        }),
      });
      showToast('Structured learning path created.');
      setShowModal(false);
      loadPaths();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create path.', 'error');
    }
  };

  const toggleCourseSelection = (courseId: number) => {
    setForm((prev) => ({
      ...prev,
      courseIds: prev.courseIds.includes(courseId)
        ? prev.courseIds.filter((id) => id !== courseId)
        : [...prev.courseIds, courseId],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Structured Learning Paths
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Curated multi-course development plans mapped to departments, job positions, and core competencies
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Learning Path</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {paths.map((lp) => (
            <div
              key={lp.id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {lp.departmentName} · {lp.positionTitle}
                  </span>
                  <span className="font-mono tabular-nums">{lp.estimatedHours} hrs</span>
                </div>

                <div className="flex items-start gap-2.5">
                  <Compass className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      {lp.title}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{lp.description}</p>
                  </div>
                </div>

                <div className="text-xs text-slate-500 pt-1">
                  Competency Focus: <span className="text-slate-800 font-medium">{lp.competencyFocus}</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Path Completion</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {lp.completionPercent}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-700 rounded-full"
                    style={{ width: `${lp.completionPercent}%` }}
                  />
                </div>

                <div className="divide-y divide-slate-100 pt-2">
                  {lp.courses.map((c, idx) => (
                    <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-slate-400">0{idx + 1}.</span>
                        <span className="text-slate-800 font-medium truncate">{c.title}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        {c.progressPercent >= 100 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span className="font-mono tabular-nums text-slate-600">
                          {c.progressPercent}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Create Learning Path
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Path Title</label>
                <input
                  required
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  required
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={form.targetDepartmentId}
                    onChange={(e) => setForm({ ...form, targetDepartmentId: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value={0}>Cross-Department</option>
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
                    value={form.targetJobPositionId}
                    onChange={(e) => setForm({ ...form, targetJobPositionId: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value={0}>All Roles</option>
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Competency Focus</label>
                  <input
                    required
                    type="text"
                    value={form.competencyFocus}
                    onChange={(e) => setForm({ ...form, competencyFocus: e.target.value })}
                    placeholder="e.g., Leadership & Strategy"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Estimated Hours</label>
                  <input
                    type="number"
                    min={1}
                    value={form.estimatedHours}
                    onChange={(e) => setForm({ ...form, estimatedHours: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Select Included Courses ({form.courseIds.length})
                </label>
                <div className="border border-slate-200 rounded-md max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {courses.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={form.courseIds.includes(c.id)}
                        onChange={() => toggleCourseSelection(c.id)}
                      />
                      <span className="text-slate-800">{c.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium"
              >
                Create Path
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
