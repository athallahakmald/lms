import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, ClipboardCheck, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Assessment, Course } from '../types/portal';

interface SubmissionItem {
  id: number;
  assessmentId: number;
  employeeId: number;
  answers: Record<string, string>;
  aiDraftFeedback: string | null;
  reviewerNotes: string | null;
  status: string;
  submittedAt: string;
}

export const LmsAssessmentsView: React.FC = () => {
  const { apiFetch, portalUser, showToast } = useAuth();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'list' | 'submissions'>('list');

  // AI Generator modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [genCourseId, setGenCourseId] = useState<number>(1);
  const [genCount, setGenCount] = useState<number>(3);
  const [genFocus, setGenFocus] = useState('');
  const [generating, setGenerating] = useState(false);

  // Take Assessment modal
  const [activeAssessment, setActiveAssessment] = useState<Assessment | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Trainer review modal
  const [reviewSubmission, setReviewSubmission] = useState<SubmissionItem | null>(null);
  const [finalScore, setFinalScore] = useState(85);
  const [reviewerNotes, setReviewerNotes] = useState('');

  const isTrainerOrAdmin =
    portalUser?.activeRole === 'SUPER_ADMIN' ||
    portalUser?.activeRole === 'ORG_ADMIN' ||
    portalUser?.activeRole === 'TRAINER';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        assessments: Assessment[];
        courses: Course[];
        submissions: SubmissionItem[];
      }>('/api/lms/assessments');
      setAssessments(res.assessments);
      setCourses(res.courses);
      setSubmissions(res.submissions);
      if (res.courses[0]) setGenCourseId(res.courses[0].id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load assessments.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerateAiDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await apiFetch('/api/lms/assessments/ai-generate', {
        method: 'POST',
        body: JSON.stringify({
          courseId: genCourseId,
          questionCount: genCount,
          includeTypes: ['MCQ', 'Essay', 'Case'],
          focusTopic: genFocus,
        }),
      });
      showToast('AI draft assessment created (Pending Trainer Approval).');
      setShowAiModal(false);
      setGenFocus('');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveAssessment = async (assessmentId: number) => {
    try {
      await apiFetch(`/api/lms/assessments/${assessmentId}/approve`, { method: 'POST' });
      showToast('Assessment approved and published to learners.');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Approval failed.', 'error');
    }
  };

  const handleSubmitAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssessment) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ result: { score: number; passed: boolean } }>(
        `/api/lms/assessments/${activeAssessment.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers }),
        }
      );
      showToast(
        `Assessment submitted · Provisional Score: ${res.result.score}% (${res.result.passed ? 'Passed' : 'Needs Review'})`
      );
      setActiveAssessment(null);
      setAnswers({});
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalizeGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewSubmission) return;
    try {
      await apiFetch(`/api/lms/submissions/${reviewSubmission.id}/finalize`, {
        method: 'POST',
        body: JSON.stringify({ finalScore, reviewerNotes }),
      });
      showToast('Submission reviewed and grade finalized.');
      setReviewSubmission(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not finalize grade.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Assessments &amp; AI Question Studio
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            AI-generated drafts require explicit trainer approval before publishing. AI scores never
            automate employment decisions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setTab('list')}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Assessments ({assessments.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('submissions')}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === 'submissions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Submissions ({submissions.length})
            </button>
          </div>

          {isTrainerOrAdmin && (
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Generate Assessment</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : tab === 'list' ? (
        <div className="space-y-4">
          {assessments.map((assm) => (
            <div
              key={assm.id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span>{assm.courseTitle}</span>
                    <span>·</span>
                    <span>{assm.assessmentType}</span>
                    <span>·</span>
                    <span
                      className={`font-medium ${
                        assm.status === 'Published' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {assm.status}
                    </span>
                    {assm.aiGenerated && (
                      <>
                        <span>·</span>
                        <span className="text-blue-700 font-medium">AI-Assisted Draft</span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-base font-semibold text-slate-900 mt-1">
                    {assm.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isTrainerOrAdmin && !assm.approvedByTrainer && (
                    <button
                      type="button"
                      onClick={() => handleApproveAssessment(assm.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; Publish</span>
                    </button>
                  )}

                  {assm.status === 'Published' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveAssessment(assm);
                        setAnswers({});
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Take Assessment</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3">
                <span className="font-mono tabular-nums">
                  {assm.questions.length} questions
                </span>
                <span>·</span>
                <span className="font-mono tabular-nums">Passing: {assm.passingScore}%</span>
                <span>·</span>
                <span className="font-mono tabular-nums">{assm.timeLimitMinutes} min limit</span>
                <span>·</span>
                <span>Rubric: {assm.rubricSummary}</span>
              </div>

              {isTrainerOrAdmin && assm.status === 'Pending Approval' && (
                <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">
                    Draft Questions Pending Trainer Sign-Off
                  </div>
                  {assm.questions.map((q, idx) => (
                    <div key={q.id} className="text-xs text-slate-700 border-t border-slate-200 pt-2">
                      <span className="font-mono font-semibold text-slate-900">
                        Q{idx + 1} [{q.questionType} · {q.points} pts]:
                      </span>{' '}
                      {q.prompt}
                      <div className="text-slate-500 mt-0.5">Rubric: {q.rubric}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-3 px-4 font-medium">Submission</th>
                <th className="py-3 px-4 font-medium">Employee ID</th>
                <th className="py-3 px-4 font-medium">AI Draft Feedback</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {submissions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono text-slate-900">SUB-{s.id}</td>
                  <td className="py-3 px-4 font-mono text-slate-700">EMP-{10000 + s.employeeId}</td>
                  <td className="py-3 px-4 text-slate-600 max-w-md truncate">
                    {s.aiDraftFeedback || 'Objective quiz auto-scored'}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800">{s.status}</td>
                  <td className="py-3 px-4 text-right">
                    {isTrainerOrAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewSubmission(s);
                          setReviewerNotes(s.reviewerNotes || '');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-100 text-xs font-medium cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 text-blue-700" />
                        <span>Review &amp; Grade</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* AI Generator Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleGenerateAiDraft}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                AI Assessment Draft Generator
              </h2>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Generates MCQ, Essay, and Case-based questions plus grading rubrics grounded in the
              selected course&apos;s uploaded documents. Requires Trainer approval before publishing.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Course</label>
                <select
                  value={genCourseId}
                  onChange={(e) => setGenCourseId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Question Count</label>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Focus Topic (optional)
                </label>
                <input
                  type="text"
                  value={genFocus}
                  onChange={(e) => setGenFocus(e.target.value)}
                  placeholder="e.g., Audit escalation and passing thresholds"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generating ? 'Generating Draft...' : 'Generate Draft'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Take Assessment Runner Modal */}
      {activeAssessment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleSubmitAttempt}
            className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs text-slate-500">{activeAssessment.courseTitle}</div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  {activeAssessment.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveAssessment(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {activeAssessment.questions.map((q, idx) => (
                <div key={q.id} className="border border-slate-200 rounded-lg p-4 space-y-2.5">
                  <div className="text-xs text-slate-500 font-mono">
                    Question {idx + 1} · {q.questionType} · {q.points} points
                  </div>
                  <div className="text-sm font-medium text-slate-900">{q.prompt}</div>

                  {q.questionType === 'MCQ' && q.options.length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      {q.options.map((opt) => (
                        <label
                          key={opt}
                          className="flex items-center gap-2.5 text-xs text-slate-800 p-2 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={opt}
                            checked={answers[String(q.id)] === opt}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [String(q.id)]: opt }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      required
                      rows={3}
                      value={answers[String(q.id)] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [String(q.id)]: e.target.value }))
                      }
                      placeholder="Write your response referencing course principles..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setActiveAssessment(null)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Assessment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Trainer Review Submission Modal */}
      {reviewSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleFinalizeGrade}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Review Submission SUB-{reviewSubmission.id}
              </h2>
              <button
                type="button"
                onClick={() => setReviewSubmission(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs space-y-1">
              <div className="font-semibold text-slate-700">AI Draft Feedback (Advisory)</div>
              <p className="text-slate-600 leading-relaxed">
                {reviewSubmission.aiDraftFeedback || 'No draft feedback attached.'}
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Approved Final Score (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={finalScore}
                  onChange={(e) => setFinalScore(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Instructor Reviewer Notes
                </label>
                <textarea
                  rows={3}
                  value={reviewerNotes}
                  onChange={(e) => setReviewerNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewSubmission(null)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-emerald-700 text-white text-xs font-medium cursor-pointer"
              >
                Approve &amp; Finalize Grade
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
