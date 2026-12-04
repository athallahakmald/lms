import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  assessmentQuestions,
  assessmentResults,
  assessments,
  assessmentSubmissions,
  auditLogs,
  competencies,
  courseEnrollments,
  courseMaterials,
  courses,
  departments,
  employeeCompetencies,
  employees,
  jobPositions,
  learningPaths,
  learningProgress,
  organizations,
  reportExports,
  roles,
  supportKnowledgeBase,
  supportMessages,
  supportTickets,
  trainingRecords,
  users,
} from './src/db/schema.ts';
import { ensureDemoSeeded, resetDemoData } from './src/db/seed.ts';
import { updateUserActiveRole, type RoleCode } from './src/db/users.ts';
import { logAudit, requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import { computeWorkforceAnalytics } from './src/services/analytics.ts';
import {
  answerAnalyticsQuery,
  askLearningAssistant,
  chatSupportAssistant,
  classifySupportTicket,
  generateAssessmentDraft,
  generateDraftSubmissionFeedback,
} from './src/services/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '4mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'meridian-learning-portal' });
});

// Session & Workspace Bootstrap
app.get('/api/session', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, user.organizationId))
      .limit(1);

    const openTickets = await db
      .select({
        id: supportTickets.id,
        ticketCode: supportTickets.ticketCode,
        subject: supportTickets.subject,
        priority: supportTickets.priority,
        status: supportTickets.status,
      })
      .from(supportTickets)
      .where(eq(supportTickets.organizationId, user.organizationId))
      .orderBy(desc(supportTickets.createdAt))
      .limit(6);

    const pendingAssessments = await db
      .select({
        id: assessments.id,
        title: assessments.title,
        status: assessments.status,
      })
      .from(assessments)
      .where(
        and(
          eq(assessments.organizationId, user.organizationId),
          eq(assessments.status, 'Pending Approval')
        )
      );

    const upcomingCourses = await db
      .select({
        id: courses.id,
        title: courses.title,
        nextSessionDate: courses.nextSessionDate,
      })
      .from(courses)
      .where(eq(courses.organizationId, user.organizationId))
      .limit(4);

    const notifications = [
      ...pendingAssessments.map((a) => ({
        id: `assm-${a.id}`,
        title: `Assessment pending approval: ${a.title}`,
        category: 'LMS Governance',
        targetView: 'lms-assessments',
      })),
      ...openTickets
        .filter((t) => t.status === 'Open' || t.priority === 'Urgent')
        .slice(0, 3)
        .map((t) => ({
          id: `tkt-${t.id}`,
          title: `${t.ticketCode} (${t.priority}): ${t.subject}`,
          category: 'Support Queue',
          targetView: 'support-tickets',
        })),
      ...upcomingCourses
        .filter((c) => Boolean(c.nextSessionDate))
        .slice(0, 2)
        .map((c) => ({
          id: `ses-${c.id}`,
          title: `Upcoming session: ${c.title} · ${c.nextSessionDate}`,
          category: 'Training Schedule',
          targetView: 'lms-courses',
        })),
    ];

    res.json({
      user,
      organization: org,
      notifications,
    });
  } catch (error) {
    console.error('Session bootstrap error:', error);
    res.status(500).json({ error: 'Failed to load portal session.' });
  }
});

app.post('/api/session/role', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const { role } = req.body as { role: RoleCode };
    const allowed: RoleCode[] = [
      'SUPER_ADMIN',
      'ORG_ADMIN',
      'TRAINER',
      'LEARNER',
      'SUPPORT_AGENT',
    ];
    if (!allowed.includes(role)) {
      return res.status(400).json({ error: 'Invalid role code.' });
    }
    if (!user.isDemoSession && req.firebaseUser) {
      await updateUserActiveRole(req.firebaseUser.uid, role);
    }
    await logAudit(
      user,
      'ROLE_CONTEXT_SWITCHED',
      'user',
      user.uid,
      `Switched active workspace role from ${user.activeRole} to ${role}`
    );
    res.json({ ok: true, activeRole: role });
  } catch (error) {
    console.error('Role switch error:', error);
    res.status(500).json({ error: 'Failed to switch role.' });
  }
});

app.post(
  '/api/demo/reset',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const orgId = await resetDemoData();
      res.json({
        ok: true,
        organizationId: orgId,
        message: 'Demo dataset reset to clean baseline (1,250 employees, 5 departments, 15 courses).',
      });
    } catch (error) {
      console.error('Demo reset failed:', error);
      res.status(500).json({ error: 'Failed to reset demo dataset.' });
    }
  }
);

// Global Workspace Search
app.get('/api/search', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const q = String(req.query.q || '').trim().toLowerCase();
    if (!q) return res.json({ courses: [], employees: [], tickets: [], kb: [] });

    const [orgCourses, orgTickets, orgKb] = await Promise.all([
      db.select().from(courses).where(eq(courses.organizationId, user.organizationId)),
      db.select().from(supportTickets).where(eq(supportTickets.organizationId, user.organizationId)),
      db.select().from(supportKnowledgeBase).where(eq(supportKnowledgeBase.organizationId, user.organizationId)),
    ]);

    const matchedCourses = orgCourses
      .filter((c) => c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q))
      .slice(0, 5);

    const matchedTickets = orgTickets
      .filter(
        (t) =>
          (user.activeRole !== 'LEARNER' || t.requesterEmail === user.email) &&
          (t.subject.toLowerCase().includes(q) || t.ticketCode.toLowerCase().includes(q))
      )
      .slice(0, 5);

    const matchedKb = orgKb
      .filter((k) => k.title.toLowerCase().includes(q) || k.category.toLowerCase().includes(q))
      .slice(0, 5);

    let matchedEmployees: Array<{ id: number; fullName: string; employeeCode: string; email: string }> = [];
    if (user.activeRole !== 'LEARNER') {
      const orgEmps = await db
        .select({
          id: employees.id,
          fullName: employees.fullName,
          employeeCode: employees.employeeCode,
          email: employees.email,
        })
        .from(employees)
        .where(eq(employees.organizationId, user.organizationId));
      matchedEmployees = orgEmps
        .filter(
          (e) =>
            e.fullName.toLowerCase().includes(q) ||
            e.employeeCode.toLowerCase().includes(q) ||
            e.email.toLowerCase().includes(q)
        )
        .slice(0, 5);
    }

    res.json({
      courses: matchedCourses,
      employees: matchedEmployees,
      tickets: matchedTickets,
      kb: matchedKb,
    });
  } catch (error) {
    console.error('Global search error:', error);
    res.status(500).json({ error: 'Search failed.' });
  }
});

// Overview & Personal Learning Dashboard
app.get('/api/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const targetEmpId = user.employeeId;

    const [orgCourses, orgAssessments, orgEnrollments, orgProgress, orgResults, orgTickets] =
      await Promise.all([
        db.select().from(courses).where(eq(courses.organizationId, user.organizationId)),
        db.select().from(assessments).where(eq(assessments.organizationId, user.organizationId)),
        targetEmpId
          ? db
              .select()
              .from(courseEnrollments)
              .where(
                and(
                  eq(courseEnrollments.organizationId, user.organizationId),
                  eq(courseEnrollments.employeeId, targetEmpId)
                )
              )
          : Promise.resolve([]),
        targetEmpId
          ? db
              .select()
              .from(learningProgress)
              .where(
                and(
                  eq(learningProgress.organizationId, user.organizationId),
                  eq(learningProgress.employeeId, targetEmpId)
                )
              )
          : Promise.resolve([]),
        targetEmpId
          ? db
              .select()
              .from(assessmentResults)
              .where(
                and(
                  eq(assessmentResults.organizationId, user.organizationId),
                  eq(assessmentResults.employeeId, targetEmpId)
                )
              )
          : Promise.resolve([]),
        db
          .select()
          .from(supportTickets)
          .where(eq(supportTickets.organizationId, user.organizationId))
          .orderBy(desc(supportTickets.createdAt))
          .limit(5),
      ]);

    const courseMap = new Map(orgCourses.map((c) => [c.id, c]));
    const progressMap = new Map(orgProgress.map((p) => [p.courseId, p]));

    const myEnrollments = orgEnrollments.map((enr) => {
      const course = courseMap.get(enr.courseId);
      const prog = progressMap.get(enr.courseId);
      return {
        enrollmentId: enr.id,
        courseId: enr.courseId,
        courseTitle: course?.title ?? 'Course',
        category: course?.category ?? 'Enterprise',
        instructorName: course?.instructorName ?? 'L&D Faculty',
        durationMinutes: course?.durationMinutes ?? 120,
        nextSessionDate: course?.nextSessionDate ?? null,
        status: enr.status,
        dueDate: enr.dueDate,
        progressPercent: prog?.progressPercent ?? 0,
        hoursSpent: prog?.hoursSpent ?? 0,
        lastAccessedAt: prog?.lastAccessedAt ?? enr.enrolledAt,
      };
    });

    const totalAssigned = myEnrollments.length;
    const inProgressCount = myEnrollments.filter((e) => e.status === 'In Progress').length;
    const completedCount = myEnrollments.filter((e) => e.status === 'Completed').length;
    const avgProgress =
      totalAssigned > 0
        ? Math.round(myEnrollments.reduce((acc, e) => acc + e.progressPercent, 0) / totalAssigned)
        : 0;

    const completedCourseIds = new Set(orgResults.map((r) => r.courseId));
    const pendingAssessmentsList = orgAssessments.filter(
      (a) =>
        a.status === 'Published' &&
        myEnrollments.some((e) => e.courseId === a.courseId) &&
        !completedCourseIds.has(a.courseId)
    );

    const upcomingSchedules = orgCourses
      .filter((c) => c.status === 'Published' && Boolean(c.nextSessionDate))
      .slice(0, 5)
      .map((c) => ({
        courseId: c.id,
        title: c.title,
        category: c.category,
        instructorName: c.instructorName,
        nextSessionDate: c.nextSessionDate!,
        durationMinutes: c.durationMinutes,
      }));

    // Include executive snapshot for leadership / admins / trainers
    const analyticsSummary =
      user.activeRole === 'SUPER_ADMIN' ||
      user.activeRole === 'ORG_ADMIN' ||
      user.activeRole === 'TRAINER'
        ? await computeWorkforceAnalytics(user.organizationId, {})
        : null;

    res.json({
      learningDashboard: {
        totalAssigned,
        inProgressCount,
        completedCount,
        pendingAssessmentsCount: pendingAssessmentsList.length,
        overallProgressPercent: avgProgress,
        myEnrollments,
        pendingAssessments: pendingAssessmentsList,
        upcomingSchedules,
        recentActivity: myEnrollments
          .slice()
          .sort(
            (a, b) =>
              new Date(b.lastAccessedAt).getTime() - new Date(a.lastAccessedAt).getTime()
          )
          .slice(0, 5),
      },
      orgSnapshot: analyticsSummary?.kpis ?? null,
      recentTickets: orgTickets.slice(0, 4),
    });
  } catch (error) {
    console.error('Overview endpoint error:', error);
    res.status(500).json({ error: 'Failed to load overview dashboard.' });
  }
});

// ========================
// MODULE 1: CORPORATE LMS
// ========================
app.get('/api/lms/courses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const [orgCourses, orgMaterials, orgDepts, orgPositions, userProgress] = await Promise.all([
      db
        .select()
        .from(courses)
        .where(eq(courses.organizationId, user.organizationId))
        .orderBy(desc(courses.createdAt)),
      db
        .select()
        .from(courseMaterials)
        .where(eq(courseMaterials.organizationId, user.organizationId)),
      db.select().from(departments).where(eq(departments.organizationId, user.organizationId)),
      db.select().from(jobPositions).where(eq(jobPositions.organizationId, user.organizationId)),
      user.employeeId
        ? db
            .select()
            .from(learningProgress)
            .where(
              and(
                eq(learningProgress.organizationId, user.organizationId),
                eq(learningProgress.employeeId, user.employeeId)
              )
            )
        : Promise.resolve([]),
    ]);

    const visibleCourses =
      user.activeRole === 'LEARNER'
        ? orgCourses.filter((c) => c.status === 'Published')
        : orgCourses;

    const progressMap = new Map(userProgress.map((p) => [p.courseId, p]));

    const enriched = visibleCourses.map((c) => ({
      ...c,
      materials: orgMaterials.filter(
        (m) =>
          m.courseId === c.id &&
          (m.allowedRoles.includes(user.activeRole) || user.activeRole === 'SUPER_ADMIN')
      ),
      myProgress: progressMap.get(c.id) ?? null,
    }));

    res.json({
      courses: enriched,
      departments: orgDepts,
      positions: orgPositions,
    });
  } catch (error) {
    console.error('Get courses error:', error);
    res.status(500).json({ error: 'Failed to load courses.' });
  }
});

app.post(
  '/api/lms/courses',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const body = req.body as {
        title: string;
        description: string;
        category: string;
        instructorName?: string;
        learningObjectives?: string[];
        targetAudience?: string;
        targetDepartmentId?: number | null;
        targetJobPositionId?: number | null;
        durationMinutes?: number;
        completionRequirement?: string;
        passingScore?: number;
        status?: string;
        nextSessionDate?: string;
      };

      if (!body.title?.trim() || !body.description?.trim()) {
        return res.status(400).json({ error: 'Course title and description are required.' });
      }

      const [created] = await db
        .insert(courses)
        .values({
          organizationId: user.organizationId,
          title: body.title.trim(),
          description: body.description.trim(),
          category: body.category || 'Operational Excellence',
          instructorName: body.instructorName || user.displayName,
          learningObjectives:
            body.learningObjectives && body.learningObjectives.length > 0
              ? body.learningObjectives
              : ['Master core operational standards and compliance checks.'],
          targetAudience: body.targetAudience || 'All Enterprise Staff',
          targetDepartmentId: body.targetDepartmentId || null,
          targetJobPositionId: body.targetJobPositionId || null,
          durationMinutes: Number(body.durationMinutes) || 120,
          completionRequirement:
            body.completionRequirement ||
            'Complete all attached learning materials and pass the final assessment.',
          passingScore: Number(body.passingScore) || 75,
          status: body.status || 'Published',
          nextSessionDate: body.nextSessionDate || '2026-12-28 10:00 UTC',
          isDemo: user.isDemoSession,
        })
        .returning();

      await logAudit(
        user,
        'COURSE_CREATED',
        'course',
        created.id,
        `Created course "${created.title}" (${created.status})`
      );

      res.status(201).json(created);
    } catch (error) {
      console.error('Create course error:', error);
      res.status(500).json({ error: 'Failed to create course.' });
    }
  }
);

app.patch(
  '/api/lms/courses/:id',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const courseId = Number(req.params.id);
      const body = req.body as Partial<{
        title: string;
        description: string;
        category: string;
        status: string;
        durationMinutes: number;
        passingScore: number;
        completionRequirement: string;
      }>;

      const [updated] = await db
        .update(courses)
        .set({
          ...body,
          updatedAt: new Date(),
        })
        .where(and(eq(courses.id, courseId), eq(courses.organizationId, user.organizationId)))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Course not found.' });
      }

      await logAudit(
        user,
        'COURSE_UPDATED',
        'course',
        updated.id,
        `Updated course "${updated.title}" (status: ${updated.status})`
      );

      res.json(updated);
    } catch (error) {
      console.error('Update course error:', error);
      res.status(500).json({ error: 'Failed to update course.' });
    }
  }
);

app.post(
  '/api/lms/courses/:id/materials',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const courseId = Number(req.params.id);
      const body = req.body as {
        title: string;
        materialType: 'PDF' | 'Document' | 'Video' | 'Guide';
        url: string;
        summary: string;
        contentText: string;
      };

      if (!body.title?.trim() || !body.contentText?.trim()) {
        return res.status(400).json({ error: 'Material title and content text are required.' });
      }

      const [created] = await db
        .insert(courseMaterials)
        .values({
          organizationId: user.organizationId,
          courseId,
          title: body.title.trim(),
          materialType: body.materialType || 'PDF',
          url: body.url || 'https://intranet.meridian-demo.example/docs/uploaded.pdf',
          summary: body.summary || body.title.trim(),
          contentText: body.contentText.trim(),
          allowedRoles: ['SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER', 'LEARNER'],
          sortOrder: 3,
          isDemo: user.isDemoSession,
        })
        .returning();

      await logAudit(
        user,
        'COURSE_MATERIAL_ADDED',
        'course_material',
        created.id,
        `Added ${created.materialType} "${created.title}" to course #${courseId}`
      );

      res.status(201).json(created);
    } catch (error) {
      console.error('Add material error:', error);
      res.status(500).json({ error: 'Failed to add learning material.' });
    }
  }
);

app.post(
  '/api/lms/courses/:id/assign',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const courseId = Number(req.params.id);
      const { targetType, targetId, dueDate } = req.body as {
        targetType: 'department' | 'position' | 'employee';
        targetId: number;
        dueDate?: string;
      };

      let targetEmployees: Array<{ id: number }> = [];
      if (targetType === 'department') {
        targetEmployees = await db
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(
              eq(employees.organizationId, user.organizationId),
              eq(employees.departmentId, Number(targetId))
            )
          );
      } else if (targetType === 'position') {
        targetEmployees = await db
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(
              eq(employees.organizationId, user.organizationId),
              eq(employees.jobPositionId, Number(targetId))
            )
          );
      } else if (targetType === 'employee') {
        targetEmployees = await db
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(
              eq(employees.organizationId, user.organizationId),
              eq(employees.id, Number(targetId))
            )
          );
      }

      if (targetEmployees.length === 0) {
        return res.status(400).json({ error: 'No matching employees found for assignment.' });
      }

      const existing = await db
        .select({ employeeId: courseEnrollments.employeeId })
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.organizationId, user.organizationId),
            eq(courseEnrollments.courseId, courseId)
          )
        );
      const existingSet = new Set(existing.map((e) => e.employeeId));
      const newTargets = targetEmployees.filter((e) => !existingSet.has(e.id));

      if (newTargets.length > 0) {
        const inserted = await db
          .insert(courseEnrollments)
          .values(
            newTargets.map((e) => ({
              organizationId: user.organizationId,
              courseId,
              employeeId: e.id,
              assignedBy: user.displayName,
              dueDate: dueDate || '2026-12-31',
              status: 'Not Started',
              isDemo: user.isDemoSession,
            }))
          )
          .returning();

        await db.insert(learningProgress).values(
          inserted.map((enr) => ({
            organizationId: user.organizationId,
            enrollmentId: enr.id,
            employeeId: enr.employeeId,
            courseId,
            progressPercent: 0,
            hoursSpent: 0,
            completedMaterialIds: [],
            isDemo: user.isDemoSession,
          }))
        );
      }

      await logAudit(
        user,
        'COURSE_ASSIGNED',
        'course',
        courseId,
        `Assigned course #${courseId} to ${targetType} #${targetId} (${newTargets.length} new enrollments)`
      );

      res.json({ ok: true, newlyEnrolled: newTargets.length, totalMatched: targetEmployees.length });
    } catch (error) {
      console.error('Assign course error:', error);
      res.status(500).json({ error: 'Failed to assign course.' });
    }
  }
);

app.post('/api/lms/progress/complete-material', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const { courseId, materialId } = req.body as { courseId: number; materialId: number };
    if (!user.employeeId) {
      return res.status(400).json({ error: 'No employee learning profile linked to this account.' });
    }

    const materials = await db
      .select()
      .from(courseMaterials)
      .where(
        and(
          eq(courseMaterials.organizationId, user.organizationId),
          eq(courseMaterials.courseId, courseId)
        )
      );

    let [prog] = await db
      .select()
      .from(learningProgress)
      .where(
        and(
          eq(learningProgress.organizationId, user.organizationId),
          eq(learningProgress.employeeId, user.employeeId),
          eq(learningProgress.courseId, courseId)
        )
      )
      .limit(1);

    if (!prog) {
      const [enr] = await db
        .insert(courseEnrollments)
        .values({
          organizationId: user.organizationId,
          courseId,
          employeeId: user.employeeId,
          assignedBy: 'Self-Enrolled',
          dueDate: '2026-12-31',
          status: 'In Progress',
          isDemo: user.isDemoSession,
        })
        .returning();

      [prog] = await db
        .insert(learningProgress)
        .values({
          organizationId: user.organizationId,
          enrollmentId: enr.id,
          employeeId: user.employeeId,
          courseId,
          progressPercent: 0,
          hoursSpent: 0.5,
          completedMaterialIds: [],
          isDemo: user.isDemoSession,
        })
        .returning();
    }

    const completedSet = new Set([...prog.completedMaterialIds, materialId]);
    const totalCount = Math.max(1, materials.length);
    const pct = Math.min(100, Math.round((completedSet.size / totalCount) * 100));
    const newStatus = pct >= 100 ? 'Completed' : 'In Progress';

    const [updatedProg] = await db
      .update(learningProgress)
      .set({
        completedMaterialIds: Array.from(completedSet),
        progressPercent: pct,
        hoursSpent: Number((prog.hoursSpent + 0.5).toFixed(2)),
        lastAccessedAt: new Date(),
      })
      .where(eq(learningProgress.id, prog.id))
      .returning();

    await db
      .update(courseEnrollments)
      .set({
        status: newStatus,
        ...(newStatus === 'Completed' ? { completedAt: new Date() } : {}),
      })
      .where(eq(courseEnrollments.id, prog.enrollmentId));

    res.json(updatedProg);
  } catch (error) {
    console.error('Complete material error:', error);
    res.status(500).json({ error: 'Failed to update material progress.' });
  }
});

app.get('/api/lms/learning-paths', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const [paths, orgCourses, orgDepts, orgPos, userProgress] = await Promise.all([
      db.select().from(learningPaths).where(eq(learningPaths.organizationId, user.organizationId)),
      db.select().from(courses).where(eq(courses.organizationId, user.organizationId)),
      db.select().from(departments).where(eq(departments.organizationId, user.organizationId)),
      db.select().from(jobPositions).where(eq(jobPositions.organizationId, user.organizationId)),
      user.employeeId
        ? db
            .select()
            .from(learningProgress)
            .where(eq(learningProgress.employeeId, user.employeeId))
        : Promise.resolve([]),
    ]);

    const courseMap = new Map(orgCourses.map((c) => [c.id, c]));
    const deptMap = new Map(orgDepts.map((d) => [d.id, d.name]));
    const posMap = new Map(orgPos.map((p) => [p.id, p.title]));
    const progMap = new Map(userProgress.map((p) => [p.courseId, p.progressPercent]));

    const enriched = paths.map((lp) => {
      const pathCourses = lp.courseIds
        .map((cid) => courseMap.get(cid))
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
        .map((c) => ({
          id: c.id,
          title: c.title,
          category: c.category,
          durationMinutes: c.durationMinutes,
          progressPercent: progMap.get(c.id) ?? 0,
        }));
      const avgCompletion =
        pathCourses.length > 0
          ? Math.round(
              pathCourses.reduce((a, b) => a + b.progressPercent, 0) / pathCourses.length
            )
          : 0;
      return {
        ...lp,
        departmentName: lp.targetDepartmentId ? deptMap.get(lp.targetDepartmentId) ?? 'All' : 'All',
        positionTitle: lp.targetJobPositionId ? posMap.get(lp.targetJobPositionId) ?? 'All Roles' : 'All Roles',
        courses: pathCourses,
        completionPercent: avgCompletion,
      };
    });

    res.json({ learningPaths: enriched, departments: orgDepts, positions: orgPos, courses: orgCourses });
  } catch (error) {
    console.error('Learning paths error:', error);
    res.status(500).json({ error: 'Failed to load learning paths.' });
  }
});

app.post(
  '/api/lms/learning-paths',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const body = req.body as {
        title: string;
        description: string;
        targetDepartmentId?: number | null;
        targetJobPositionId?: number | null;
        competencyFocus: string;
        estimatedHours: number;
        courseIds: number[];
      };

      const [created] = await db
        .insert(learningPaths)
        .values({
          organizationId: user.organizationId,
          title: body.title,
          description: body.description,
          targetDepartmentId: body.targetDepartmentId || null,
          targetJobPositionId: body.targetJobPositionId || null,
          competencyFocus: body.competencyFocus || 'Core Enterprise Competency',
          estimatedHours: Number(body.estimatedHours) || 6,
          courseIds: body.courseIds || [],
          isDemo: user.isDemoSession,
        })
        .returning();

      await logAudit(
        user,
        'LEARNING_PATH_CREATED',
        'learning_path',
        created.id,
        `Created learning path "${created.title}"`
      );
      res.status(201).json(created);
    } catch (error) {
      console.error('Create learning path error:', error);
      res.status(500).json({ error: 'Failed to create learning path.' });
    }
  }
);

// Assessments & AI Question Builder
app.get('/api/lms/assessments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const [orgAssessments, orgQuestions, orgCourses, orgSubmissions, orgResults] =
      await Promise.all([
        db
          .select()
          .from(assessments)
          .where(eq(assessments.organizationId, user.organizationId))
          .orderBy(desc(assessments.createdAt)),
        db
          .select()
          .from(assessmentQuestions)
          .where(eq(assessmentQuestions.organizationId, user.organizationId)),
        db.select().from(courses).where(eq(courses.organizationId, user.organizationId)),
        db
          .select()
          .from(assessmentSubmissions)
          .where(eq(assessmentSubmissions.organizationId, user.organizationId))
          .orderBy(desc(assessmentSubmissions.submittedAt))
          .limit(30),
        user.employeeId
          ? db
              .select()
              .from(assessmentResults)
              .where(
                and(
                  eq(assessmentResults.organizationId, user.organizationId),
                  eq(assessmentResults.employeeId, user.employeeId)
                )
              )
          : Promise.resolve([]),
      ]);

    const courseMap = new Map(orgCourses.map((c) => [c.id, c.title]));
    const visibleAssessments =
      user.activeRole === 'LEARNER'
        ? orgAssessments.filter((a) => a.status === 'Published' && a.approvedByTrainer)
        : orgAssessments;

    const enriched = visibleAssessments.map((a) => ({
      ...a,
      courseTitle: courseMap.get(a.courseId) ?? 'Course',
      questions: orgQuestions
        .filter((q) => q.assessmentId === a.id)
        .sort((x, y) => x.sortOrder - y.sortOrder),
    }));

    const visibleSubmissions =
      user.activeRole === 'LEARNER' && user.employeeId
        ? orgSubmissions.filter((s) => s.employeeId === user.employeeId)
        : orgSubmissions;

    res.json({
      assessments: enriched,
      courses: orgCourses,
      submissions: visibleSubmissions,
      myResults: orgResults,
    });
  } catch (error) {
    console.error('Get assessments error:', error);
    res.status(500).json({ error: 'Failed to load assessments.' });
  }
});

app.post(
  '/api/lms/assessments/ai-generate',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const { courseId, questionCount, includeTypes, focusTopic } = req.body as {
        courseId: number;
        questionCount?: number;
        includeTypes?: string[];
        focusTopic?: string;
      };

      const draft = await generateAssessmentDraft({
        organizationId: user.organizationId,
        courseId: Number(courseId),
        questionCount: Number(questionCount) || 4,
        includeTypes: includeTypes && includeTypes.length > 0 ? includeTypes : ['MCQ', 'Essay', 'Case'],
        focusTopic,
      });

      const [createdAssessment] = await db
        .insert(assessments)
        .values({
          organizationId: user.organizationId,
          courseId: Number(courseId),
          title: draft.title,
          assessmentType: 'AI-Assisted Draft',
          passingScore: 75,
          timeLimitMinutes: 30,
          aiGenerated: true,
          approvedByTrainer: false,
          approvedByName: null,
          status: 'Pending Approval',
          rubricSummary: draft.rubricSummary,
          isDemo: user.isDemoSession,
        })
        .returning();

      const insertedQuestions = await db
        .insert(assessmentQuestions)
        .values(
          draft.questions.map((q, idx) => ({
            organizationId: user.organizationId,
            assessmentId: createdAssessment.id,
            questionType: q.questionType,
            prompt: q.prompt,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            rubric: q.rubric,
            points: q.points || 25,
            aiGenerated: true,
            approved: false,
            sortOrder: idx + 1,
            isDemo: user.isDemoSession,
          }))
        )
        .returning();

      await logAudit(
        user,
        'AI_ASSESSMENT_DRAFT_GENERATED',
        'assessment',
        createdAssessment.id,
        `Generated AI assessment draft "${createdAssessment.title}" with ${insertedQuestions.length} questions awaiting trainer approval.`
      );

      res.status(201).json({
        assessment: createdAssessment,
        questions: insertedQuestions,
      });
    } catch (error) {
      console.error('AI assessment generation failed:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Failed to generate AI assessment draft.',
      });
    }
  }
);

app.post(
  '/api/lms/assessments/:id/approve',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const assessmentId = Number(req.params.id);

      const [updated] = await db
        .update(assessments)
        .set({
          approvedByTrainer: true,
          approvedByName: user.displayName,
          status: 'Published',
        })
        .where(
          and(
            eq(assessments.id, assessmentId),
            eq(assessments.organizationId, user.organizationId)
          )
        )
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Assessment not found.' });
      }

      await db
        .update(assessmentQuestions)
        .set({ approved: true })
        .where(eq(assessmentQuestions.assessmentId, assessmentId));

      await logAudit(
        user,
        'ASSESSMENT_APPROVED_AND_PUBLISHED',
        'assessment',
        updated.id,
        `Trainer ${user.displayName} approved and published "${updated.title}"`
      );

      res.json(updated);
    } catch (error) {
      console.error('Approve assessment error:', error);
      res.status(500).json({ error: 'Failed to approve assessment.' });
    }
  }
);

app.post('/api/lms/assessments/:id/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const assessmentId = Number(req.params.id);
    const { answers } = req.body as { answers: Record<string, string> };

    const [assm] = await db
      .select()
      .from(assessments)
      .where(
        and(eq(assessments.id, assessmentId), eq(assessments.organizationId, user.organizationId))
      )
      .limit(1);

    if (!assm) return res.status(404).json({ error: 'Assessment not found.' });

    const qs = await db
      .select()
      .from(assessmentQuestions)
      .where(eq(assessmentQuestions.assessmentId, assessmentId));

    let earned = 0;
    let totalPoints = 0;
    const openResponses: Array<{ prompt: string; rubric: string; answer: string }> = [];

    for (const q of qs) {
      totalPoints += q.points;
      const ans = (answers[String(q.id)] || '').trim();
      if (q.questionType === 'MCQ') {
        if (ans.toLowerCase() === q.correctAnswer.trim().toLowerCase()) {
          earned += q.points;
        }
      } else if (ans.length > 10) {
        // Provisional credit pending trainer final approval
        earned += Math.round(q.points * 0.8);
        openResponses.push({ prompt: q.prompt, rubric: q.rubric, answer: ans });
      }
    }

    let aiDraftFeedback = 'All objective items scored deterministically.';
    if (openResponses.length > 0) {
      try {
        aiDraftFeedback = await generateDraftSubmissionFeedback({
          questionPrompt: openResponses[0].prompt,
          rubric: openResponses[0].rubric,
          learnerAnswer: openResponses[0].answer,
        });
      } catch (err) {
        console.warn('AI draft feedback unavailable:', err);
        aiDraftFeedback = 'Submission received and queued for trainer rubric grading.';
      }
    }

    const scorePct = totalPoints > 0 ? Math.round((earned / totalPoints) * 100) : 0;
    const empId = user.employeeId ?? 1;

    const [submission] = await db
      .insert(assessmentSubmissions)
      .values({
        organizationId: user.organizationId,
        assessmentId,
        employeeId: empId,
        answers,
        aiDraftFeedback,
        status: openResponses.length > 0 ? 'AI Draft Reviewed' : 'Approved & Graded',
        isDemo: user.isDemoSession,
      })
      .returning();

    const [result] = await db
      .insert(assessmentResults)
      .values({
        organizationId: user.organizationId,
        submissionId: submission.id,
        assessmentId,
        employeeId: empId,
        courseId: assm.courseId,
        score: scorePct,
        maxScore: 100,
        passed: scorePct >= assm.passingScore,
        gradedBy: openResponses.length > 0 ? 'AI Draft (Pending Trainer Review)' : 'Automated MCQ Scoring',
        isDemo: user.isDemoSession,
      })
      .returning();

    res.status(201).json({ submission, result });
  } catch (error) {
    console.error('Submit assessment error:', error);
    res.status(500).json({ error: 'Failed to submit assessment.' });
  }
});

app.post(
  '/api/lms/submissions/:id/finalize',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const submissionId = Number(req.params.id);
      const { finalScore, reviewerNotes } = req.body as {
        finalScore: number;
        reviewerNotes: string;
      };

      const [updatedSub] = await db
        .update(assessmentSubmissions)
        .set({
          reviewerNotes,
          status: 'Approved & Graded',
        })
        .where(
          and(
            eq(assessmentSubmissions.id, submissionId),
            eq(assessmentSubmissions.organizationId, user.organizationId)
          )
        )
        .returning();

      if (!updatedSub) return res.status(404).json({ error: 'Submission not found.' });

      await db
        .update(assessmentResults)
        .set({
          score: Number(finalScore),
          passed: Number(finalScore) >= 75,
          gradedBy: user.displayName,
        })
        .where(eq(assessmentResults.submissionId, submissionId));

      await logAudit(
        user,
        'SUBMISSION_GRADE_FINALIZED',
        'assessment_submission',
        submissionId,
        `Finalized grade ${finalScore}% by ${user.displayName}`
      );

      res.json(updatedSub);
    } catch (error) {
      console.error('Finalize submission error:', error);
      res.status(500).json({ error: 'Failed to finalize grade.' });
    }
  }
);

// Grounded AI Learning Assistant (RAG)
app.post('/api/ai/learning-assistant', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const { question, mode, courseId } = req.body as {
      question: string;
      mode?: 'qa' | 'summarize' | 'study_guide' | 'recommend';
      courseId?: number | null;
    };
    if (!question?.trim()) {
      return res.status(400).json({ error: 'Please enter a question or topic.' });
    }
    const result = await askLearningAssistant({
      organizationId: user.organizationId,
      userRole: user.activeRole,
      question: question.trim(),
      mode: mode || 'qa',
      courseId: courseId ?? null,
    });
    res.json(result);
  } catch (error) {
    console.error('AI Learning Assistant error:', error);
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : 'AI Learning Assistant failed to process request.',
    });
  }
});

// =======================================
// MODULE 2: WORKFORCE ANALYTICS & REPORTS
// =======================================
app.get(
  '/api/analytics/dashboard',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const filters = {
        departmentId: req.query.departmentId ? Number(req.query.departmentId) : null,
        jobPositionId: req.query.jobPositionId ? Number(req.query.jobPositionId) : null,
        courseId: req.query.courseId ? Number(req.query.courseId) : null,
        employmentGroup: req.query.employmentGroup ? String(req.query.employmentGroup) : null,
        dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : null,
        dateTo: req.query.dateTo ? String(req.query.dateTo) : null,
      };
      const data = await computeWorkforceAnalytics(user.organizationId, filters);
      res.json(data);
    } catch (error) {
      console.error('Analytics error:', error);
      res.status(500).json({ error: 'Failed to compute workforce analytics.' });
    }
  }
);

app.post(
  '/api/ai/analytics-query',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const { question, filters } = req.body as {
        question: string;
        filters?: Record<string, string | number | null>;
      };
      if (!question?.trim()) {
        return res.status(400).json({ error: 'Question is required.' });
      }
      const snapshot = await computeWorkforceAnalytics(user.organizationId, {
        departmentId: filters?.departmentId ? Number(filters.departmentId) : null,
        jobPositionId: filters?.jobPositionId ? Number(filters.jobPositionId) : null,
        courseId: filters?.courseId ? Number(filters.courseId) : null,
        employmentGroup: filters?.employmentGroup ? String(filters.employmentGroup) : null,
      });

      const condensedSnapshot = {
        kpis: snapshot.kpis,
        departmentPerformance: snapshot.departmentPerformance,
        topSkillsGaps: snapshot.skillsGaps.slice(0, 8),
        employeeGroupGaps: snapshot.employeeGroupGaps,
        coursePerformance: snapshot.coursePerformance.map((c) => ({
          title: c.title,
          completionRate: c.completionRate,
          avgAssessmentScore: c.avgAssessmentScore,
          learningImprovement: c.learningImprovement ?? 'Insufficient Data',
        })),
        effectivenessSummary: {
          avgPreTest: snapshot.effectiveness.avgPreTest,
          avgPostTest: snapshot.effectiveness.avgPostTest,
          avgImprovement: snapshot.effectiveness.avgImprovement,
        },
        workforceCapability: {
          certifiedEmployees: snapshot.workforceCapability.certifiedEmployees,
          certificationRate: snapshot.workforceCapability.certificationRate,
          avgExperienceYears: snapshot.workforceCapability.avgExperienceYears,
        },
      };

      const answer = await answerAnalyticsQuery({
        question: question.trim(),
        analyticsSnapshot: condensedSnapshot,
      });

      res.json({
        answer,
        groundedMetrics: condensedSnapshot.kpis,
      });
    } catch (error) {
      console.error('AI Analytics Assistant error:', error);
      res.status(500).json({
        error:
          error instanceof Error ? error.message : 'AI Analytics Assistant request failed.',
      });
    }
  }
);

app.post(
  '/api/competencies',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const { name, category, description } = req.body as {
        name: string;
        category: string;
        description: string;
      };
      if (!name?.trim() || !category?.trim()) {
        return res.status(400).json({ error: 'Competency name and category are required.' });
      }
      const [created] = await db
        .insert(competencies)
        .values({
          organizationId: user.organizationId,
          name: name.trim(),
          category: category.trim(),
          description: description || 'Enterprise role competency standard.',
          isDemo: user.isDemoSession,
        })
        .returning();

      await logAudit(
        user,
        'COMPETENCY_ADDED',
        'competency',
        created.id,
        `Added competency "${created.name}" under ${created.category}`
      );
      res.status(201).json(created);
    } catch (error) {
      console.error('Create competency error:', error);
      res.status(500).json({ error: 'Failed to create competency.' });
    }
  }
);

// Reports & CSV/PDF Exports
app.get(
  '/api/reports',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const history = await db
        .select()
        .from(reportExports)
        .where(eq(reportExports.organizationId, user.organizationId))
        .orderBy(desc(reportExports.createdAt));

      const depts = await db
        .select()
        .from(departments)
        .where(eq(departments.organizationId, user.organizationId));

      res.json({ history, departments: depts });
    } catch (error) {
      console.error('Get reports error:', error);
      res.status(500).json({ error: 'Failed to load reports.' });
    }
  }
);

app.post(
  '/api/reports/export',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const { reportType, format, departmentId, dateFrom, dateTo } = req.body as {
        reportType: string;
        format: 'CSV' | 'PDF';
        departmentId?: number | null;
        dateFrom?: string;
        dateTo?: string;
      };

      const analytics = await computeWorkforceAnalytics(user.organizationId, {
        departmentId: departmentId ?? null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
      });

      let rows: Array<Record<string, string | number>> = [];
      if (reportType === 'Skills Gap Analysis') {
        rows = analytics.skillsGaps.map((g) => ({
          Competency: g.name,
          Category: g.category,
          TargetScore: g.targetScore,
          ActualScore: g.actualScore,
          CompetencyGap: g.competencyGap,
          CoveragePercent: g.coveragePercent,
          PrimaryDepartment: g.primaryAffectedDepartment,
        }));
      } else if (reportType === 'Training Effectiveness') {
        rows = analytics.effectiveness.byCourse.map((c) => ({
          Course: c.title,
          Category: c.category,
          CompletionRate: c.completionRate,
          AvgPreTest: c.avgPreTest ?? 'Insufficient Data',
          AvgPostTest: c.avgPostTest ?? 'Insufficient Data',
          LearningImprovement: c.learningImprovement ?? 'Insufficient Data',
        }));
      } else {
        rows = analytics.departmentPerformance.map((d) => ({
          Department: d.departmentName,
          Employees: d.employeeCount,
          Enrollments: d.enrollments,
          CompletionRate: d.completionRate,
          LearningHours: d.learningHours,
          AvgAssessmentScore: d.avgAssessmentScore,
          AvgCompetencyGap: d.avgCompetencyGap,
        }));
      }

      const [saved] = await db
        .insert(reportExports)
        .values({
          organizationId: user.organizationId,
          reportName: `${reportType} (${format})`,
          reportType,
          format,
          filters: {
            departmentId: departmentId ? String(departmentId) : 'All',
            dateFrom: dateFrom || '2026-07-01',
            dateTo: dateTo || '2026-12-31',
          },
          generatedBy: user.displayName,
          rowCount: rows.length,
          isDemo: user.isDemoSession,
        })
        .returning();

      await logAudit(
        user,
        'REPORT_GENERATED',
        'report_export',
        saved.id,
        `Exported ${reportType} as ${format} (${rows.length} summary rows)`
      );

      res.json({ exportRecord: saved, rows, kpis: analytics.kpis });
    } catch (error) {
      console.error('Export report error:', error);
      res.status(500).json({ error: 'Failed to generate report.' });
    }
  }
);

// ==========================================
// MODULE 3: CUSTOMER SERVICES & SUPPORT
// ==========================================
app.get('/api/support/kb', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const articles = await db
      .select()
      .from(supportKnowledgeBase)
      .where(eq(supportKnowledgeBase.organizationId, user.organizationId))
      .orderBy(desc(supportKnowledgeBase.updatedAt));
    res.json({ articles });
  } catch (error) {
    console.error('Get KB error:', error);
    res.status(500).json({ error: 'Failed to load knowledge base.' });
  }
});

app.post(
  '/api/support/kb',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'SUPPORT_AGENT'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const { title, category, content, troubleshootingSteps, approvedForAi } = req.body as {
        title: string;
        category: string;
        content: string;
        troubleshootingSteps: string[];
        approvedForAi?: boolean;
      };

      if (!title?.trim() || !content?.trim()) {
        return res.status(400).json({ error: 'Title and content are required.' });
      }

      const [created] = await db
        .insert(supportKnowledgeBase)
        .values({
          organizationId: user.organizationId,
          title: title.trim(),
          category: category || 'Other Support Requests',
          content: content.trim(),
          troubleshootingSteps: troubleshootingSteps || [],
          approvedForAi: approvedForAi ?? true,
          updatedBy: user.displayName,
          isDemo: user.isDemoSession,
        })
        .returning();

      await logAudit(user, 'KB_ARTICLE_CREATED', 'support_kb', created.id, `Added KB "${created.title}"`);
      res.status(201).json(created);
    } catch (error) {
      console.error('Create KB error:', error);
      res.status(500).json({ error: 'Failed to add knowledge base article.' });
    }
  }
);

app.patch(
  '/api/support/kb/:id',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'SUPPORT_AGENT'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const kbId = Number(req.params.id);
      const body = req.body as Partial<{
        title: string;
        category: string;
        content: string;
        troubleshootingSteps: string[];
        approvedForAi: boolean;
      }>;

      const [updated] = await db
        .update(supportKnowledgeBase)
        .set({
          ...body,
          updatedBy: user.displayName,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(supportKnowledgeBase.id, kbId),
            eq(supportKnowledgeBase.organizationId, user.organizationId)
          )
        )
        .returning();

      if (!updated) return res.status(404).json({ error: 'Article not found.' });
      res.json(updated);
    } catch (error) {
      console.error('Update KB error:', error);
      res.status(500).json({ error: 'Failed to update knowledge base article.' });
    }
  }
);

app.post('/api/ai/support-chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const { message, history } = req.body as {
      message: string;
      history?: Array<{ role: string; text: string }>;
    };
    if (!message?.trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const result = await chatSupportAssistant({
      organizationId: user.organizationId,
      message: message.trim(),
      history: history || [],
    });

    res.json(result);
  } catch (error) {
    console.error('AI Support Chat error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'AI Support Chat failed.',
    });
  }
});

app.get('/api/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const allTickets = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.organizationId, user.organizationId))
      .orderBy(desc(supportTickets.createdAt));

    const visibleTickets =
      user.activeRole === 'LEARNER' || user.activeRole === 'TRAINER'
        ? allTickets.filter(
            (t) => t.userId === user.id || t.requesterEmail === user.email
          )
        : allTickets;

    const ticketIds = visibleTickets.map((t) => t.id);
    const msgs =
      ticketIds.length > 0
        ? await db
            .select()
            .from(supportMessages)
            .where(inArray(supportMessages.ticketId, ticketIds))
        : [];

    const enriched = visibleTickets.map((t) => ({
      ...t,
      messages: msgs
        .filter((m) => m.ticketId === t.id)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    }));

    res.json({ tickets: enriched });
  } catch (error) {
    console.error('Get tickets error:', error);
    res.status(500).json({ error: 'Failed to load support tickets.' });
  }
});

app.post('/api/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const { subject, description, category, priority, escalatedFromChat, chatTranscript } =
      req.body as {
        subject: string;
        description: string;
        category?: string;
        priority?: 'Low' | 'Medium' | 'High' | 'Urgent';
        escalatedFromChat?: boolean;
        chatTranscript?: Array<{ role: string; text: string }>;
      };

    if (!subject?.trim() || !description?.trim()) {
      return res.status(400).json({ error: 'Ticket subject and description are required.' });
    }

    let aiCategory = category || 'Other Support Requests';
    let aiPriority: 'Low' | 'Medium' | 'High' | 'Urgent' = priority || 'Medium';

    try {
      const classified = await classifySupportTicket({
        subject: subject.trim(),
        description: description.trim(),
      });
      if (!category) aiCategory = classified.category;
      aiPriority = classified.priority;
    } catch (err) {
      console.warn('AI ticket classification fallback used:', err);
    }

    const ticketCode = `TKT-${Math.floor(4100 + Math.random() * 5800)}`;

    const [created] = await db
      .insert(supportTickets)
      .values({
        organizationId: user.organizationId,
        ticketCode,
        userId: user.id,
        requesterName: user.displayName,
        requesterEmail: user.email,
        category: aiCategory,
        subject: subject.trim(),
        description: description.trim(),
        priority: priority || aiPriority,
        aiSuggestedPriority: aiPriority,
        priorityOverridden: Boolean(priority && priority !== aiPriority),
        status: 'Open',
        assignedAgentName: 'Claire Moreau [DEMO]',
        escalatedFromChat: Boolean(escalatedFromChat),
        isDemo: user.isDemoSession,
      })
      .returning();

    const messageInserts: Array<typeof supportMessages.$inferInsert> = [];
    if (chatTranscript && chatTranscript.length > 0) {
      for (const msg of chatTranscript) {
        messageInserts.push({
          organizationId: user.organizationId,
          ticketId: created.id,
          senderRole: msg.role === 'assistant' ? 'AI Assistant' : 'User',
          senderName: msg.role === 'assistant' ? 'Meridian AI Support' : user.displayName,
          body: msg.text,
          isDemo: user.isDemoSession,
        });
      }
    } else {
      messageInserts.push({
        organizationId: user.organizationId,
        ticketId: created.id,
        senderRole: 'User',
        senderName: user.displayName,
        body: description.trim(),
        isDemo: user.isDemoSession,
      });
    }

    const insertedMsgs = await db.insert(supportMessages).values(messageInserts).returning();

    await logAudit(
      user,
      'SUPPORT_TICKET_CREATED',
      'support_ticket',
      created.id,
      `Created ${created.ticketCode} (${created.category}, ${created.priority})`
    );

    res.status(201).json({ ...created, messages: insertedMsgs });
  } catch (error) {
    console.error('Create ticket error:', error);
    res.status(500).json({ error: 'Failed to create support ticket.' });
  }
});

app.patch(
  '/api/support/tickets/:id',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'SUPPORT_AGENT'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const ticketId = Number(req.params.id);
      const { status, priority, assignedAgentName } = req.body as {
        status?: string;
        priority?: string;
        assignedAgentName?: string;
      };

      const [existing] = await db
        .select()
        .from(supportTickets)
        .where(
          and(
            eq(supportTickets.id, ticketId),
            eq(supportTickets.organizationId, user.organizationId)
          )
        )
        .limit(1);

      if (!existing) return res.status(404).json({ error: 'Ticket not found.' });

      const priorityOverridden =
        priority && existing.aiSuggestedPriority
          ? priority !== existing.aiSuggestedPriority
          : existing.priorityOverridden;

      const [updated] = await db
        .update(supportTickets)
        .set({
          ...(status ? { status } : {}),
          ...(priority ? { priority, priorityOverridden } : {}),
          ...(assignedAgentName ? { assignedAgentName } : {}),
          ...(status === 'Resolved' || status === 'Closed'
            ? { resolvedAt: new Date() }
            : {}),
        })
        .where(eq(supportTickets.id, ticketId))
        .returning();

      await logAudit(
        user,
        'SUPPORT_TICKET_UPDATED',
        'support_ticket',
        updated.id,
        `Updated ${updated.ticketCode}: status=${updated.status}, priority=${updated.priority}`
      );

      res.json(updated);
    } catch (error) {
      console.error('Update ticket error:', error);
      res.status(500).json({ error: 'Failed to update ticket.' });
    }
  }
);

app.post('/api/support/tickets/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const ticketId = Number(req.params.id);
    const { body } = req.body as { body: string };
    if (!body?.trim()) return res.status(400).json({ error: 'Message body is required.' });

    const senderRole =
      user.activeRole === 'SUPPORT_AGENT' ||
      user.activeRole === 'ORG_ADMIN' ||
      user.activeRole === 'SUPER_ADMIN'
        ? 'Support Agent'
        : 'User';

    const [msg] = await db
      .insert(supportMessages)
      .values({
        organizationId: user.organizationId,
        ticketId,
        senderRole,
        senderName: user.displayName,
        body: body.trim(),
        isDemo: user.isDemoSession,
      })
      .returning();

    res.status(201).json(msg);
  } catch (error) {
    console.error('Ticket message error:', error);
    res.status(500).json({ error: 'Failed to post ticket message.' });
  }
});

// ==========================================
// EMPLOYEES & LEARNING PROFILES
// ==========================================
app.get('/api/employees', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const search = String(req.query.q || '').trim().toLowerCase();
    const deptFilter = req.query.departmentId ? Number(req.query.departmentId) : null;
    const limit = Math.min(100, Number(req.query.limit) || 40);
    const page = Math.max(1, Number(req.query.page) || 1);

    const [allEmps, depts, positions] = await Promise.all([
      db.select().from(employees).where(eq(employees.organizationId, user.organizationId)),
      db.select().from(departments).where(eq(departments.organizationId, user.organizationId)),
      db.select().from(jobPositions).where(eq(jobPositions.organizationId, user.organizationId)),
    ]);

    const deptMap = new Map(depts.map((d) => [d.id, d.name]));
    const posMap = new Map(positions.map((p) => [p.id, p.title]));

    // Privacy-by-design: Learners only see their own profile
    const scoped =
      user.activeRole === 'LEARNER' && user.employeeId
        ? allEmps.filter((e) => e.id === user.employeeId)
        : allEmps;

    const filtered = scoped.filter((e) => {
      if (deptFilter && e.departmentId !== deptFilter) return false;
      if (search) {
        return (
          e.fullName.toLowerCase().includes(search) ||
          e.employeeCode.toLowerCase().includes(search) ||
          e.email.toLowerCase().includes(search)
        );
      }
      return true;
    });

    const total = filtered.length;
    const slice = filtered.slice((page - 1) * limit, page * limit).map((e) => ({
      ...e,
      departmentName: deptMap.get(e.departmentId) ?? 'General',
      jobTitle: posMap.get(e.jobPositionId) ?? 'Specialist',
    }));

    res.json({
      employees: slice,
      total,
      page,
      limit,
      departments: depts,
      positions,
    });
  } catch (error) {
    console.error('Get employees error:', error);
    res.status(500).json({ error: 'Failed to load employees.' });
  }
});

app.get('/api/employees/:id/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.portalUser!;
    const empId = Number(req.params.id);

    if (user.activeRole === 'LEARNER' && user.employeeId && empId !== user.employeeId) {
      return res.status(403).json({
        error: 'Access denied: Learners may only view their own learning profile.',
      });
    }

    const [emp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.id, empId), eq(employees.organizationId, user.organizationId)))
      .limit(1);

    if (!emp) return res.status(404).json({ error: 'Employee not found.' });

    const [
      [dept],
      [pos],
      enrollments,
      progress,
      results,
      empComps,
      allCourses,
      allComps,
    ] = await Promise.all([
      db.select().from(departments).where(eq(departments.id, emp.departmentId)).limit(1),
      db.select().from(jobPositions).where(eq(jobPositions.id, emp.jobPositionId)).limit(1),
      db.select().from(courseEnrollments).where(eq(courseEnrollments.employeeId, emp.id)),
      db.select().from(learningProgress).where(eq(learningProgress.employeeId, emp.id)),
      db.select().from(assessmentResults).where(eq(assessmentResults.employeeId, emp.id)),
      db.select().from(employeeCompetencies).where(eq(employeeCompetencies.employeeId, emp.id)),
      db.select().from(courses).where(eq(courses.organizationId, user.organizationId)),
      db.select().from(competencies).where(eq(competencies.organizationId, user.organizationId)),
    ]);

    const courseMap = new Map(allCourses.map((c) => [c.id, c]));
    const progMap = new Map(progress.map((p) => [p.courseId, p]));
    const compMap = new Map(allComps.map((c) => [c.id, c]));

    const totalHours = Number(progress.reduce((a, b) => a + b.hoursSpent, 0).toFixed(1));

    res.json({
      employee: {
        ...emp,
        departmentName: dept?.name ?? 'General',
        jobTitle: pos?.title ?? 'Specialist',
      },
      totalLearningHours: totalHours,
      assignedCourses: enrollments.map((e) => ({
        ...e,
        courseTitle: courseMap.get(e.courseId)?.title ?? 'Course',
        category: courseMap.get(e.courseId)?.category ?? 'Enterprise',
        progressPercent: progMap.get(e.courseId)?.progressPercent ?? 0,
        hoursSpent: progMap.get(e.courseId)?.hoursSpent ?? 0,
      })),
      assessmentResults: results.map((r) => ({
        ...r,
        courseTitle: courseMap.get(r.courseId)?.title ?? 'Course',
      })),
      competencies: empComps.map((ec) => ({
        ...ec,
        name: compMap.get(ec.competencyId)?.name ?? 'Competency',
        category: compMap.get(ec.competencyId)?.category ?? 'General',
        gap: Number((ec.targetScore - ec.actualScore).toFixed(1)),
      })),
    });
  } catch (error) {
    console.error('Employee profile error:', error);
    res.status(500).json({ error: 'Failed to load employee profile.' });
  }
});

app.post(
  '/api/employees',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const { fullName, email, departmentId, jobPositionId, employmentGroup } = req.body as {
        fullName: string;
        email: string;
        departmentId: number;
        jobPositionId: number;
        employmentGroup: string;
      };

      if (!fullName?.trim() || !email?.trim()) {
        return res.status(400).json({ error: 'Full name and email are required.' });
      }

      const [created] = await db
        .insert(employees)
        .values({
          organizationId: user.organizationId,
          employeeCode: `EMP-${Math.floor(11300 + Math.random() * 8000)}`,
          fullName: fullName.trim(),
          email: email.trim(),
          departmentId: Number(departmentId),
          jobPositionId: Number(jobPositionId),
          employmentGroup: employmentGroup || 'Full-Time',
          hireDate: '2026-12-04',
          status: 'Active',
          certifications: [],
          experienceYears: 3,
          isDemo: user.isDemoSession,
        })
        .returning();

      await logAudit(
        user,
        'EMPLOYEE_CREATED',
        'employee',
        created.id,
        `Added employee ${created.fullName} (${created.employeeCode})`
      );

      res.status(201).json(created);
    } catch (error) {
      console.error('Create employee error:', error);
      res.status(500).json({ error: 'Failed to add employee.' });
    }
  }
);

// ==========================================
// SETTINGS, ROLES & AUDIT LOGS
// ==========================================
app.get(
  '/api/settings',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const [orgRows, roleRows, userRows, logRows] = await Promise.all([
        db.select().from(organizations).where(eq(organizations.id, user.organizationId)),
        db.select().from(roles),
        db.select().from(users).where(eq(users.organizationId, user.organizationId)),
        db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.organizationId, user.organizationId))
          .orderBy(desc(auditLogs.createdAt))
          .limit(40),
      ]);

      res.json({
        organization: orgRows[0],
        roles: roleRows,
        users: userRows,
        auditLogs: logRows,
      });
    } catch (error) {
      console.error('Settings error:', error);
      res.status(500).json({ error: 'Failed to load settings.' });
    }
  }
);

app.patch(
  '/api/settings/organization',
  requireAuth,
  requireRole('SUPER_ADMIN', 'ORG_ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.portalUser!;
      const { name, industry, domain, settings } = req.body as {
        name?: string;
        industry?: string;
        domain?: string;
        settings?: {
          aiGroundingStrict: boolean;
          aiAdvisoryDisclaimer: string;
          defaultPassingScore: number;
          demoModeEnabled: boolean;
          activeAiModel: string;
        };
      };

      const [existing] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, user.organizationId))
        .limit(1);

      if (!existing) return res.status(404).json({ error: 'Organization not found.' });

      const [updated] = await db
        .update(organizations)
        .set({
          ...(name ? { name } : {}),
          ...(industry ? { industry } : {}),
          ...(domain ? { domain } : {}),
          ...(settings ? { settings } : {}),
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, user.organizationId))
        .returning();

      await logAudit(
        user,
        'ORG_SETTINGS_UPDATED',
        'organization',
        updated.id,
        `Updated organization & AI governance settings`
      );

      res.json(updated);
    } catch (error) {
      console.error('Update org settings error:', error);
      res.status(500).json({ error: 'Failed to update organization settings.' });
    }
  }
);

// Vite / Static Serving
async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Enterprise Portal running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
