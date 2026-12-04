import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Search,
  Send,
  Upload,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Course, Department, JobPosition } from '../types/portal';

export const LmsCoursesView: React.FC = () => {
  const { apiFetch, portalUser, showToast } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMaterialModal, setShowMaterialModal] = useState<Course | null>(null);
  const [showAssignModal, setShowAssignModal] = useState<Course | null>(null);

  // Create Course state
  const [newCourse, setNewCourse] = useState({
    title: '',
    description: '',
    category: 'Cybersecurity & Compliance',
    durationMinutes: 120,
    passingScore: 75,
    targetAudience: 'All Enterprise Staff',
    completionRequirement: 'Review all attached materials and score >= 75% on final assessment.',
    objectivesText: 'Apply enterprise compliance standards\nComplete practical scenario evaluation',
  });

  // Upload Material state
  const [newMaterial, setNewMaterial] = useState({
    title: '',
    materialType: 'PDF' as 'PDF' | 'Document' | 'Video' | 'Guide',
    url: '',
    summary: '',
    contentText: '',
  });

  // Assign Course state
  const [assignTargetType, setAssignTargetType] = useState<'department' | 'position' | 'employee'>(
    'department'
  );
  const [assignTargetId, setAssignTargetId] = useState<number>(1);
  const [assignDueDate, setAssignDueDate] = useState('2026-12-31');

  const canManage =
    portalUser?.activeRole === 'SUPER_ADMIN' ||
    portalUser?.activeRole === 'ORG_ADMIN' ||
    portalUser?.activeRole === 'TRAINER';

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        courses: Course[];
        departments: Department[];
        positions: JobPosition[];
      }>('/api/lms/courses');
      setCourses(res.courses);
      setDepartments(res.departments);
      setPositions(res.positions);
      if (res.departments[0]) setAssignTargetId(res.departments[0].id);
      if (selectedCourse) {
        const refreshed = res.courses.find((c) => c.id === selectedCourse.id);
        if (refreshed) setSelectedCourse(refreshed);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load courses.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, selectedCourse, showToast]);

  useEffect(() => {
    loadCourses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = ['All', ...Array.from(new Set(courses.map((c) => c.category)))];

  const filtered = courses.filter((c) => {
    if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
    if (statusFilter !== 'All' && c.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.instructorName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/lms/courses', {
        method: 'POST',
        body: JSON.stringify({
          ...newCourse,
          learningObjectives: newCourse.objectivesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      showToast('Course created and published to catalog.');
      setShowCreateModal(false);
      setNewCourse({
        title: '',
        description: '',
        category: 'Cybersecurity & Compliance',
        durationMinutes: 120,
        passingScore: 75,
        targetAudience: 'All Enterprise Staff',
        completionRequirement: 'Review all attached materials and score >= 75% on final assessment.',
        objectivesText: 'Apply enterprise compliance standards\nComplete practical scenario evaluation',
      });
      loadCourses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create course.', 'error');
    }
  };

  const handleToggleArchive = async (course: Course) => {
    const nextStatus = course.status === 'Archived' ? 'Published' : 'Archived';
    try {
      await apiFetch(`/api/lms/courses/${course.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(`Course "${course.title}" set to ${nextStatus}.`);
      loadCourses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showMaterialModal) return;
    try {
      await apiFetch(`/api/lms/courses/${showMaterialModal.id}/materials`, {
        method: 'POST',
        body: JSON.stringify(newMaterial),
      });
      showToast('Learning material uploaded and indexed for AI Learning Assistant.');
      setShowMaterialModal(null);
      setNewMaterial({ title: '', materialType: 'PDF', url: '', summary: '', contentText: '' });
      loadCourses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleAssignCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAssignModal) return;
    try {
      const res = await apiFetch<{ newlyEnrolled: number; totalMatched: number }>(
        `/api/lms/courses/${showAssignModal.id}/assign`,
        {
          method: 'POST',
          body: JSON.stringify({
            targetType: assignTargetType,
            targetId: assignTargetId,
            dueDate: assignDueDate,
          }),
        }
      );
      showToast(
        `Assigned course (${res.newlyEnrolled} new enrollments across ${res.totalMatched} matched staff).`
      );
      setShowAssignModal(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment failed.', 'error');
    }
  };

  const handleMarkMaterialComplete = async (courseId: number, materialId: number) => {
    try {
      await apiFetch('/api/lms/progress/complete-material', {
        method: 'POST',
        body: JSON.stringify({ courseId, materialId }),
      });
      showToast('Learning progress updated.');
      loadCourses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update progress.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Corporate Course Catalog &amp; Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {courses.length} structured training programs · Materials are indexed for grounded AI Q&amp;A
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter courses..."
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {canManage && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="All">All Statuses</option>
              <option value="Published">Published</option>
              <option value="Draft">Draft</option>
              <option value="Archived">Archived</option>
            </select>
          )}

          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Course</span>
            </button>
          )}
        </div>
      </div>

      {/* Course Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-56 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900">No courses match the current filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('All');
              setStatusFilter('All');
            }}
            className="text-xs text-blue-700 hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((course) => {
            const pct = course.myProgress?.progressPercent ?? 0;
            return (
              <div
                key={course.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="truncate">{course.category}</span>
                    <span
                      className={`font-medium shrink-0 ml-2 ${
                        course.status === 'Published'
                          ? 'text-emerald-700'
                          : course.status === 'Archived'
                            ? 'text-slate-400'
                            : 'text-amber-700'
                      }`}
                    >
                      {course.status}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-semibold text-slate-900 leading-snug">
                    {course.title}
                  </h3>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {course.description}
                  </p>

                  <div className="text-xs text-slate-500 pt-1 flex items-center gap-2 flex-wrap">
                    <span>{course.instructorName}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{course.durationMinutes} min</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      {course.materials.length} materials
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">My Progress</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-700 rounded-full" style={{ width: `${pct}%` }} />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCourse(course)}
                      className="flex-1 px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
                    >
                      Open Course
                    </button>

                    {canManage && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Upload material"
                          onClick={() => setShowMaterialModal(course)}
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Assign course"
                          onClick={() => setShowAssignModal(course)}
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={course.status === 'Archived' ? 'Restore course' : 'Archive course'}
                          onClick={() => handleToggleArchive(course)}
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Course Detail Drawer */}
      {selectedCourse && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="p-6 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500">
                  {selectedCourse.category} · {selectedCourse.targetAudience}
                </div>
                <h2 className="font-display text-xl font-semibold text-slate-900 mt-1">
                  {selectedCourse.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCourse(null)}
                className="p-1.5 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 flex-1">
              <div className="rounded-lg overflow-hidden border border-slate-200 h-44">
                <img
                  src="/src/assets/images/course_leadership_cover_1796406027603.jpg"
                  alt={selectedCourse.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="grid grid-cols-3 gap-4 border border-slate-200 rounded-lg p-4 text-xs">
                <div>
                  <div className="text-slate-500">Instructor</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {selectedCourse.instructorName}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Estimated Duration</div>
                  <div className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                    {selectedCourse.durationMinutes} minutes
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Passing Threshold</div>
                  <div className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                    {selectedCourse.passingScore}%
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-1.5">Description</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {selectedCourse.description}
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Learning Objectives</h3>
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-5">
                  {selectedCourse.learningObjectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Course Materials ({selectedCourse.materials.length})
                  </h3>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setShowMaterialModal(selectedCourse)}
                      className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      + Add Material
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {selectedCourse.materials.map((mat) => {
                    const isCompleted =
                      selectedCourse.myProgress?.completedMaterialIds.includes(mat.id) ?? false;
                    return (
                      <div
                        key={mat.id}
                        className="border border-slate-200 rounded-lg p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            {mat.materialType === 'Video' ? (
                              <Video className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                            )}
                            <div>
                              <div className="text-sm font-medium text-slate-900">{mat.title}</div>
                              <div className="text-xs text-slate-500">
                                {mat.materialType} · {mat.summary}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleMarkMaterialComplete(selectedCourse.id, mat.id)}
                            className={`px-3 py-1 rounded text-xs font-medium shrink-0 cursor-pointer ${
                              isCompleted
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-blue-700 text-white hover:bg-blue-800'
                            }`}
                          >
                            {isCompleted ? 'Completed' : 'Mark Complete'}
                          </button>
                        </div>

                        <div className="bg-slate-50 border border-slate-100 rounded p-3 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                          {mat.contentText}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 text-xs text-slate-600 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Completion Requirement: {selectedCourse.completionRequirement}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Course Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleCreateCourse}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Create Training Course
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Course Title</label>
                <input
                  required
                  type="text"
                  value={newCourse.title}
                  onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                  placeholder="e.g., Enterprise Cloud FinOps & Cost Governance"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <input
                    required
                    type="text"
                    value={newCourse.category}
                    onChange={(e) => setNewCourse({ ...newCourse, category: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Duration (minutes)
                  </label>
                  <input
                    required
                    type="number"
                    min={15}
                    value={newCourse.durationMinutes}
                    onChange={(e) =>
                      setNewCourse({ ...newCourse, durationMinutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  required
                  rows={2}
                  value={newCourse.description}
                  onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Learning Objectives (one per line)
                </label>
                <textarea
                  rows={3}
                  value={newCourse.objectivesText}
                  onChange={(e) => setNewCourse({ ...newCourse, objectivesText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Audience</label>
                <input
                  type="text"
                  value={newCourse.targetAudience}
                  onChange={(e) => setNewCourse({ ...newCourse, targetAudience: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
              >
                Publish Course
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upload Material Modal */}
      {showMaterialModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleAddMaterial}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Add Learning Material
              </h2>
              <button
                type="button"
                onClick={() => setShowMaterialModal(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">Course: {showMaterialModal.title}</p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Material Title</label>
                <input
                  required
                  type="text"
                  value={newMaterial.title}
                  onChange={(e) => setNewMaterial({ ...newMaterial, title: e.target.value })}
                  placeholder="e.g., Q4 Policy Compliance Checklist PDF"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={newMaterial.materialType}
                    onChange={(e) =>
                      setNewMaterial({
                        ...newMaterial,
                        materialType: e.target.value as 'PDF' | 'Document' | 'Video' | 'Guide',
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="PDF">PDF Document</option>
                    <option value="Document">Policy Document</option>
                    <option value="Video">Video Link</option>
                    <option value="Guide">Study Guide</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Resource URL</label>
                  <input
                    type="url"
                    value={newMaterial.url}
                    onChange={(e) => setNewMaterial({ ...newMaterial, url: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Summary</label>
                <input
                  required
                  type="text"
                  value={newMaterial.summary}
                  onChange={(e) => setNewMaterial({ ...newMaterial, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Document Text / Transcript (used for AI Grounding)
                </label>
                <textarea
                  required
                  rows={4}
                  value={newMaterial.contentText}
                  onChange={(e) =>
                    setNewMaterial({ ...newMaterial, contentText: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMaterialModal(null)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                Save Material
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Course Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleAssignCourse}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Assign Training Program
              </h2>
              <button
                type="button"
                onClick={() => setShowAssignModal(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{showAssignModal.title}</p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Assignment Scope</label>
                <select
                  value={assignTargetType}
                  onChange={(e) => {
                    const next = e.target.value as 'department' | 'position' | 'employee';
                    setAssignTargetType(next);
                    if (next === 'department' && departments[0]) setAssignTargetId(departments[0].id);
                    if (next === 'position' && positions[0]) setAssignTargetId(positions[0].id);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  <option value="department">Entire Department</option>
                  <option value="position">Job Position</option>
                  <option value="employee">Single Employee ID</option>
                </select>
              </div>

              {assignTargetType === 'department' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={assignTargetId}
                    onChange={(e) => setAssignTargetId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {assignTargetType === 'position' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Job Position</label>
                  <select
                    value={assignTargetId}
                    onChange={(e) => setAssignTargetId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.level})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {assignTargetType === 'employee' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Employee ID</label>
                  <input
                    type="number"
                    min={1}
                    value={assignTargetId}
                    onChange={(e) => setAssignTargetId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Due Date</label>
                <input
                  type="date"
                  value={assignDueDate}
                  onChange={(e) => setAssignDueDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAssignModal(null)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Assign Program</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
