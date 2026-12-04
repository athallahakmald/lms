import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  assessmentResults,
  competencies,
  courseEnrollments,
  courses,
  departments,
  employeeCompetencies,
  employees,
  jobCompetencies,
  jobPositions,
  learningProgress,
  trainingRecords,
} from '../db/schema.ts';

export interface AnalyticsFilters {
  departmentId?: number | null;
  jobPositionId?: number | null;
  courseId?: number | null;
  employmentGroup?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export async function computeWorkforceAnalytics(
  organizationId: number,
  filters: AnalyticsFilters = {}
) {
  const [
    deptRows,
    posRows,
    empRows,
    courseRows,
    enrollmentRows,
    progressRows,
    resultRows,
    compRows,
    empCompRows,
    jobCompRows,
    trainingRows,
  ] = await Promise.all([
    db.select().from(departments).where(eq(departments.organizationId, organizationId)),
    db.select().from(jobPositions).where(eq(jobPositions.organizationId, organizationId)),
    db.select().from(employees).where(eq(employees.organizationId, organizationId)),
    db.select().from(courses).where(eq(courses.organizationId, organizationId)),
    db.select().from(courseEnrollments).where(eq(courseEnrollments.organizationId, organizationId)),
    db.select().from(learningProgress).where(eq(learningProgress.organizationId, organizationId)),
    db.select().from(assessmentResults).where(eq(assessmentResults.organizationId, organizationId)),
    db.select().from(competencies).where(eq(competencies.organizationId, organizationId)),
    db.select().from(employeeCompetencies).where(eq(employeeCompetencies.organizationId, organizationId)),
    db.select().from(jobCompetencies).where(eq(jobCompetencies.organizationId, organizationId)),
    db.select().from(trainingRecords).where(eq(trainingRecords.organizationId, organizationId)),
  ]);

  // Filter employees by department, jobPosition, employmentGroup
  const filteredEmployees = empRows.filter((e) => {
    if (filters.departmentId && e.departmentId !== filters.departmentId) return false;
    if (filters.jobPositionId && e.jobPositionId !== filters.jobPositionId) return false;
    if (
      filters.employmentGroup &&
      filters.employmentGroup !== 'All' &&
      e.employmentGroup !== filters.employmentGroup
    ) {
      return false;
    }
    return true;
  });

  const empIdSet = new Set(filteredEmployees.map((e) => e.id));
  const empMap = new Map(empRows.map((e) => [e.id, e]));
  const deptMap = new Map(deptRows.map((d) => [d.id, d]));
  const posMap = new Map(posRows.map((p) => [p.id, p]));
  const courseMap = new Map(courseRows.map((c) => [c.id, c]));
  const compMap = new Map(compRows.map((c) => [c.id, c]));

  const filteredEnrollments = enrollmentRows.filter((enr) => {
    if (!empIdSet.has(enr.employeeId)) return false;
    if (filters.courseId && enr.courseId !== filters.courseId) return false;
    return true;
  });

  const filteredProgress = progressRows.filter((p) => {
    if (!empIdSet.has(p.employeeId)) return false;
    if (filters.courseId && p.courseId !== filters.courseId) return false;
    return true;
  });

  const filteredResults = resultRows.filter((r) => {
    if (!empIdSet.has(r.employeeId)) return false;
    if (filters.courseId && r.courseId !== filters.courseId) return false;
    return true;
  });

  const filteredTraining = trainingRows.filter((t) => {
    if (!empIdSet.has(t.employeeId)) return false;
    if (filters.courseId && t.courseId !== filters.courseId) return false;
    if (filters.dateFrom && t.completionDate < filters.dateFrom) return false;
    if (filters.dateTo && t.completionDate > filters.dateTo) return false;
    return true;
  });

  const filteredEmpComps = empCompRows.filter((ec) => empIdSet.has(ec.employeeId));

  // 1. Executive KPIs
  const totalEmployees = filteredEmployees.length;
  const activeLearnerIds = new Set(
    filteredProgress.filter((p) => p.progressPercent > 0).map((p) => p.employeeId)
  );
  const totalActiveLearners = activeLearnerIds.size;
  const totalTrainingPrograms = filters.courseId
    ? courseRows.filter((c) => c.id === filters.courseId).length
    : courseRows.filter((c) => c.status === 'Published').length;

  const completedEnrollments = filteredEnrollments.filter((e) => e.status === 'Completed').length;
  const trainingCompletionRate =
    filteredEnrollments.length > 0
      ? Number(((completedEnrollments / filteredEnrollments.length) * 100).toFixed(1))
      : 0;

  const averageAssessmentScore =
    filteredResults.length > 0
      ? Number(
          (
            filteredResults.reduce((acc, r) => acc + r.score, 0) / filteredResults.length
          ).toFixed(1)
        )
      : 0;

  const totalLearningHours = Number(
    filteredProgress.reduce((acc, p) => acc + p.hoursSpent, 0).toFixed(1)
  );

  const metCompetencies = filteredEmpComps.filter(
    (ec) => ec.actualScore >= ec.targetScore
  ).length;
  const competencyCoverage =
    filteredEmpComps.length > 0
      ? Number(((metCompetencies / filteredEmpComps.length) * 100).toFixed(1))
      : 0;

  const empWithGapsSet = new Set(
    filteredEmpComps
      .filter((ec) => ec.targetScore - ec.actualScore >= 10)
      .map((ec) => ec.employeeId)
  );
  const employeesWithSkillsGaps = empWithGapsSet.size;

  // 2. Monthly learning participation & completion trends
  const monthMap = new Map<
    string,
    { month: string; completions: number; partial: number; hours: number; participants: Set<number> }
  >();
  for (const rec of filteredTraining) {
    const m = rec.completionDate.slice(0, 7);
    if (!monthMap.has(m)) {
      monthMap.set(m, {
        month: m,
        completions: 0,
        partial: 0,
        hours: 0,
        participants: new Set<number>(),
      });
    }
    const bucket = monthMap.get(m)!;
    if (rec.attendanceStatus === 'Attended') bucket.completions += 1;
    else bucket.partial += 1;
    bucket.hours += rec.learningHours;
    bucket.participants.add(rec.employeeId);
  }
  const monthlyTrends = Array.from(monthMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      month: m.month,
      participants: m.participants.size,
      completions: m.completions,
      inProgress: m.partial,
      learningHours: Number(m.hours.toFixed(1)),
    }));

  // 3. Department performance & learning hours
  const departmentPerformance = deptRows.map((d) => {
    const dEmps = filteredEmployees.filter((e) => e.departmentId === d.id);
    const dEmpIds = new Set(dEmps.map((e) => e.id));
    const dEnr = filteredEnrollments.filter((enr) => dEmpIds.has(enr.employeeId));
    const dCompleted = dEnr.filter((enr) => enr.status === 'Completed').length;
    const dProg = filteredProgress.filter((p) => dEmpIds.has(p.employeeId));
    const dHours = Number(dProg.reduce((acc, p) => acc + p.hoursSpent, 0).toFixed(1));
    const dRes = filteredResults.filter((r) => dEmpIds.has(r.employeeId));
    const dAvgScore =
      dRes.length > 0
        ? Number((dRes.reduce((acc, r) => acc + r.score, 0) / dRes.length).toFixed(1))
        : 0;
    const dComps = filteredEmpComps.filter((ec) => dEmpIds.has(ec.employeeId));
    const dAvgGap =
      dComps.length > 0
        ? Number(
            (
              dComps.reduce((acc, ec) => acc + (ec.targetScore - ec.actualScore), 0) /
              dComps.length
            ).toFixed(1)
          )
        : 0;

    return {
      departmentId: d.id,
      departmentName: d.name,
      departmentCode: d.code,
      employeeCount: dEmps.length,
      enrollments: dEnr.length,
      completionRate:
        dEnr.length > 0 ? Number(((dCompleted / dEnr.length) * 100).toFixed(1)) : 0,
      learningHours: dHours,
      avgAssessmentScore: dAvgScore,
      avgCompetencyGap: dAvgGap,
    };
  });

  // 4. Assessment score distribution
  const scoreBuckets = [
    { range: 'Below 60%', min: 0, max: 59.99, count: 0 },
    { range: '60% – 74%', min: 60, max: 74.99, count: 0 },
    { range: '75% – 84%', min: 75, max: 84.99, count: 0 },
    { range: '85% – 100%', min: 85, max: 100, count: 0 },
  ];
  for (const r of filteredResults) {
    const b = scoreBuckets.find((sb) => r.score >= sb.min && r.score <= sb.max);
    if (b) b.count += 1;
  }

  // 5. Course performance & Training Effectiveness (Post - Pre or Insufficient Data)
  const coursePerformance = courseRows.map((c) => {
    const cEnr = filteredEnrollments.filter((enr) => enr.courseId === c.id);
    const cCompleted = cEnr.filter((enr) => enr.status === 'Completed').length;
    const cRes = filteredResults.filter((r) => r.courseId === c.id);
    const cAvgScore =
      cRes.length > 0
        ? Number((cRes.reduce((acc, r) => acc + r.score, 0) / cRes.length).toFixed(1))
        : null;
    const cTrain = filteredTraining.filter(
      (t) => t.courseId === c.id && t.preTestScore !== null && t.postTestScore !== null
    );
    const avgPreTest =
      cTrain.length > 0
        ? Number(
            (cTrain.reduce((a, b) => a + (b.preTestScore ?? 0), 0) / cTrain.length).toFixed(1)
          )
        : null;
    const avgPostTest =
      cTrain.length > 0
        ? Number(
            (cTrain.reduce((a, b) => a + (b.postTestScore ?? 0), 0) / cTrain.length).toFixed(1)
          )
        : null;
    const improvement =
      avgPreTest !== null && avgPostTest !== null
        ? Number((avgPostTest - avgPreTest).toFixed(1))
        : null;

    return {
      courseId: c.id,
      title: c.title,
      category: c.category,
      enrollments: cEnr.length,
      completedCount: cCompleted,
      completionRate:
        cEnr.length > 0 ? Number(((cCompleted / cEnr.length) * 100).toFixed(1)) : 0,
      avgAssessmentScore: cAvgScore,
      prePostSampleSize: cTrain.length,
      avgPreTest,
      avgPostTest,
      learningImprovement: improvement, // null => UI displays "Insufficient Data"
    };
  });

  // 6. Department-level training effectiveness
  const departmentEffectiveness = deptRows.map((d) => {
    const dTrain = filteredTraining.filter(
      (t) =>
        t.departmentId === d.id && t.preTestScore !== null && t.postTestScore !== null
    );
    const avgPre =
      dTrain.length > 0
        ? Number(
            (dTrain.reduce((a, b) => a + (b.preTestScore ?? 0), 0) / dTrain.length).toFixed(1)
          )
        : null;
    const avgPost =
      dTrain.length > 0
        ? Number(
            (dTrain.reduce((a, b) => a + (b.postTestScore ?? 0), 0) / dTrain.length).toFixed(1)
          )
        : null;
    return {
      departmentId: d.id,
      departmentName: d.name,
      sampleSize: dTrain.length,
      avgPreTest: avgPre,
      avgPostTest: avgPost,
      learningImprovement:
        avgPre !== null && avgPost !== null ? Number((avgPost - avgPre).toFixed(1)) : null,
    };
  });

  // Overall Pre/Post stats
  const validPrePost = filteredTraining.filter(
    (t) => t.preTestScore !== null && t.postTestScore !== null
  );
  const overallPreTest =
    validPrePost.length > 0
      ? Number(
          (
            validPrePost.reduce((a, b) => a + (b.preTestScore ?? 0), 0) / validPrePost.length
          ).toFixed(1)
        )
      : null;
  const overallPostTest =
    validPrePost.length > 0
      ? Number(
          (
            validPrePost.reduce((a, b) => a + (b.postTestScore ?? 0), 0) /
            validPrePost.length
          ).toFixed(1)
        )
      : null;

  // 7. Competency Mapping & Skills Gap Analysis (Gap = Target - Actual)
  const competencySummary = compRows.map((comp) => {
    const rows = filteredEmpComps.filter((ec) => ec.competencyId === comp.id);
    const jc = jobCompRows.find((j) => j.competencyId === comp.id);
    const requiredLevel = jc?.requiredLevel ?? 4;
    const avgCurrentLevel =
      rows.length > 0
        ? Number((rows.reduce((a, b) => a + b.currentLevel, 0) / rows.length).toFixed(1))
        : 0;
    const avgActual =
      rows.length > 0
        ? Number((rows.reduce((a, b) => a + b.actualScore, 0) / rows.length).toFixed(1))
        : 0;
    const avgTarget =
      rows.length > 0
        ? Number((rows.reduce((a, b) => a + b.targetScore, 0) / rows.length).toFixed(1))
        : jc?.targetScore ?? 84;
    const gap = Number((avgTarget - avgActual).toFixed(1));
    const metCount = rows.filter((r) => r.actualScore >= r.targetScore).length;
    const coveragePct =
      rows.length > 0 ? Number(((metCount / rows.length) * 100).toFixed(1)) : 0;

    // Find affected departments & recommended courses
    const deptCounts = new Map<string, { sumGap: number; count: number }>();
    for (const r of rows) {
      const emp = empMap.get(r.employeeId);
      const dName = emp ? deptMap.get(emp.departmentId)?.name ?? 'General' : 'General';
      if (!deptCounts.has(dName)) deptCounts.set(dName, { sumGap: 0, count: 0 });
      const entry = deptCounts.get(dName)!;
      entry.sumGap += r.targetScore - r.actualScore;
      entry.count += 1;
    }
    const primaryDepartment =
      Array.from(deptCounts.entries())
        .map(([name, v]) => ({ name, avgGap: v.sumGap / v.count }))
        .sort((a, b) => b.avgGap - a.avgGap)[0]?.name ?? 'Cross-Department';

    const recommendedCourses = courseRows
      .filter((c) => c.category === comp.category)
      .slice(0, 2)
      .map((c) => ({ id: c.id, title: c.title }));

    return {
      competencyId: comp.id,
      name: comp.name,
      category: comp.category,
      requiredLevel,
      avgCurrentLevel,
      targetScore: avgTarget,
      actualScore: avgActual,
      competencyGap: gap,
      coveragePercent: coveragePct,
      assessedEmployees: rows.length,
      primaryAffectedDepartment: primaryDepartment,
      recommendedCourses,
    };
  });

  // Skills gaps by employment group
  const groupSummaryMap = new Map<
    string,
    { group: string; employeeCount: number; gapSum: number; compCount: number; completed: number; totalEnr: number }
  >();
  for (const emp of filteredEmployees) {
    if (!groupSummaryMap.has(emp.employmentGroup)) {
      groupSummaryMap.set(emp.employmentGroup, {
        group: emp.employmentGroup,
        employeeCount: 0,
        gapSum: 0,
        compCount: 0,
        completed: 0,
        totalEnr: 0,
      });
    }
    groupSummaryMap.get(emp.employmentGroup)!.employeeCount += 1;
  }
  for (const ec of filteredEmpComps) {
    const emp = empMap.get(ec.employeeId);
    if (!emp) continue;
    const g = groupSummaryMap.get(emp.employmentGroup);
    if (g) {
      g.gapSum += ec.targetScore - ec.actualScore;
      g.compCount += 1;
    }
  }
  for (const enr of filteredEnrollments) {
    const emp = empMap.get(enr.employeeId);
    if (!emp) continue;
    const g = groupSummaryMap.get(emp.employmentGroup);
    if (g) {
      g.totalEnr += 1;
      if (enr.status === 'Completed') g.completed += 1;
    }
  }
  const employeeGroupGaps = Array.from(groupSummaryMap.values()).map((g) => ({
    employmentGroup: g.group,
    employeeCount: g.employeeCount,
    avgCompetencyGap: g.compCount > 0 ? Number((g.gapSum / g.compCount).toFixed(1)) : 0,
    completionRate: g.totalEnr > 0 ? Number(((g.completed / g.totalEnr) * 100).toFixed(1)) : 0,
  }));

  // 8. Workforce Capability Insights (certifications, experience, high-readiness / development cohorts)
  const certifiedEmployees = filteredEmployees.filter((e) => e.certifications.length > 0).length;
  const avgExperienceYears =
    filteredEmployees.length > 0
      ? Number(
          (
            filteredEmployees.reduce((a, b) => a + b.experienceYears, 0) /
            filteredEmployees.length
          ).toFixed(1)
        )
      : 0;

  const attendanceSummary = {
    attended: filteredTraining.filter((t) => t.attendanceStatus === 'Attended').length,
    partial: filteredTraining.filter((t) => t.attendanceStatus === 'Partial').length,
    absent: filteredTraining.filter((t) => t.attendanceStatus === 'Absent').length,
  };

  return {
    kpis: {
      totalEmployees,
      totalActiveLearners,
      totalTrainingPrograms,
      trainingCompletionRate,
      averageAssessmentScore,
      totalLearningHours,
      competencyCoverage,
      employeesWithSkillsGaps,
    },
    monthlyTrends,
    departmentPerformance,
    scoreBuckets,
    coursePerformance,
    effectiveness: {
      overallSampleSize: validPrePost.length,
      avgPreTest: overallPreTest,
      avgPostTest: overallPostTest,
      avgImprovement:
        overallPreTest !== null && overallPostTest !== null
          ? Number((overallPostTest - overallPreTest).toFixed(1))
          : null,
      byCourse: coursePerformance,
      byDepartment: departmentEffectiveness,
    },
    competencyMapping: competencySummary,
    skillsGaps: [...competencySummary].sort((a, b) => b.competencyGap - a.competencyGap),
    employeeGroupGaps,
    workforceCapability: {
      certifiedEmployees,
      certificationRate:
        totalEmployees > 0 ? Number(((certifiedEmployees / totalEmployees) * 100).toFixed(1)) : 0,
      avgExperienceYears,
      attendanceSummary,
      topPriorityDepartments: [...departmentPerformance].sort(
        (a, b) => b.avgCompetencyGap - a.avgCompetencyGap
      ),
    },
    filtersApplied: {
      departments: deptRows.map((d) => ({ id: d.id, name: d.name, code: d.code })),
      positions: posRows.map((p) => ({
        id: p.id,
        title: p.title,
        departmentId: p.departmentId,
      })),
      courses: courseRows.map((c) => ({ id: c.id, title: c.title, category: c.category })),
      employmentGroups: ['All', 'Full-Time', 'Management', 'Technical Specialist', 'Early Career'],
    },
    meta: {
      totalEnrollmentsEvaluated: filteredEnrollments.length,
      totalAssessmentsEvaluated: filteredResults.length,
      totalPositions: posMap.size,
      totalCourses: courseMap.size,
      totalCompetencies: compMap.size,
    },
  };
}
