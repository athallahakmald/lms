import { eq } from 'drizzle-orm';
import { db } from './index.ts';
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
  jobCompetencies,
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
  userRoles,
  users,
} from './schema.ts';
import { ROLE_DEFINITIONS, type RoleCode } from './users.ts';

let seedPromise: Promise<number> | null = null;

// Deterministic pseudo-random generator for reproducible synthetic enterprise data
function makePrng(seed = 20261204) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

async function insertInChunks<T extends Record<string, unknown>>(
  table: Parameters<typeof db.insert>[0],
  rows: T[],
  chunkSize = 400
) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    await db.insert(table).values(chunk as never);
  }
}

const FIRST_NAMES = [
  'Elena', 'Marcus', 'Priya', 'Daniel', 'Sora', 'Henrik', 'Nadia', 'Samuel',
  'Claire', 'Tariq', 'Hannah', 'Victor', 'Mei', 'Lucas', 'Amara', 'Jonas',
  'Kiran', 'Rachel', 'Owen', 'Sofia', 'David', 'Lina', 'Mateo', 'Chloe',
  'Aiden', 'Fatima', 'Noah', 'Camille', 'Rohan', 'Zoe', 'Arthur', 'Yuki',
];

const LAST_NAMES = [
  'Vance', 'Chen', 'Patel', 'Lindqvist', 'Al-Mansoor', 'Kowalski', 'Takahashi',
  'Moreau', 'Okafor', 'Bennett', 'Solberg', 'Hernandez', 'Richter', 'Nair',
  'Gallagher', 'Sato', 'Mercer', 'Navarro', 'Keller', 'Bhatt', 'Laurent',
  'Cho', 'Zimmerman', 'Silva', 'Haddad', 'Novak', 'Park', 'Ferreira',
];

const EMPLOYMENT_GROUPS = [
  'Full-Time',
  'Management',
  'Technical Specialist',
  'Early Career',
];

const CERTIFICATIONS_POOL = [
  'ISO 27001 Lead Practitioner',
  'Cloud Architecture Associate',
  'Enterprise Risk Management',
  'Agile Delivery Lead',
  'Financial Governance & Audit',
  'Applied AI Ethics Certificate',
];

export async function ensureDemoSeeded(): Promise<number> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      const existingOrg = await db
        .select()
        .from(organizations)
        .where(eq(organizations.slug, 'meridian-global-demo'))
        .limit(1);

      if (existingOrg.length > 0) {
        const existingEmps = await db
          .select({ id: employees.id })
          .from(employees)
          .where(eq(employees.organizationId, existingOrg[0].id))
          .limit(1);
        if (existingEmps.length > 0) {
          return existingOrg[0].id;
        }
      }

      return await seedDemoOrganization();
    } catch (error) {
      seedPromise = null;
      throw error;
    }
  })();

  return seedPromise;
}

export async function resetDemoData(): Promise<number> {
  seedPromise = null;
  const demoOrgs = await db
    .select()
    .from(organizations)
    .where(eq(organizations.slug, 'meridian-global-demo'));

  if (demoOrgs.length > 0) {
    const orgId = demoOrgs[0].id;
    // Delete in strict reverse foreign-key order
    await db.delete(auditLogs).where(eq(auditLogs.organizationId, orgId));
    await db.delete(reportExports).where(eq(reportExports.organizationId, orgId));
    await db.delete(supportMessages).where(eq(supportMessages.organizationId, orgId));
    await db.delete(supportTickets).where(eq(supportTickets.organizationId, orgId));
    await db.delete(supportKnowledgeBase).where(eq(supportKnowledgeBase.organizationId, orgId));
    await db.delete(trainingRecords).where(eq(trainingRecords.organizationId, orgId));
    await db.delete(employeeCompetencies).where(eq(employeeCompetencies.organizationId, orgId));
    await db.delete(jobCompetencies).where(eq(jobCompetencies.organizationId, orgId));
    await db.delete(competencies).where(eq(competencies.organizationId, orgId));
    await db.delete(assessmentResults).where(eq(assessmentResults.organizationId, orgId));
    await db.delete(assessmentSubmissions).where(eq(assessmentSubmissions.organizationId, orgId));
    await db.delete(assessmentQuestions).where(eq(assessmentQuestions.organizationId, orgId));
    await db.delete(assessments).where(eq(assessments.organizationId, orgId));
    await db.delete(learningProgress).where(eq(learningProgress.organizationId, orgId));
    await db.delete(courseEnrollments).where(eq(courseEnrollments.organizationId, orgId));
    await db.delete(learningPaths).where(eq(learningPaths.organizationId, orgId));
    await db.delete(courseMaterials).where(eq(courseMaterials.organizationId, orgId));
    await db.delete(courses).where(eq(courses.organizationId, orgId));
    await db.delete(employees).where(eq(employees.organizationId, orgId));
    await db.delete(jobPositions).where(eq(jobPositions.organizationId, orgId));
    await db.delete(departments).where(eq(departments.organizationId, orgId));
    await db.delete(userRoles).where(eq(userRoles.organizationId, orgId));
    // Preserve real Firebase-authenticated users, only remove demo synthetic users
    await db.delete(users).where(eq(users.isDemo, true));
    await db.delete(organizations).where(eq(organizations.id, orgId));
  }

  return await ensureDemoSeeded();
}

async function seedDemoOrganization(): Promise<number> {
  const rand = makePrng(20261204);

  // 1. Roles (global lookup)
  const roleCodes = Object.keys(ROLE_DEFINITIONS) as RoleCode[];
  const roleMap: Record<string, number> = {};
  for (const code of roleCodes) {
    const def = ROLE_DEFINITIONS[code];
    const [inserted] = await db
      .insert(roles)
      .values({
        code,
        name: def.name,
        description: def.description,
        permissions: def.permissions,
      })
      .onConflictDoUpdate({
        target: roles.code,
        set: { name: def.name, description: def.description, permissions: def.permissions },
      })
      .returning();
    roleMap[code] = inserted.id;
  }

  // 2. Demo Organization
  const [org] = await db
    .insert(organizations)
    .values({
      name: 'Meridian Global Holdings (DEMO DATA)',
      slug: 'meridian-global-demo',
      industry: 'Global Enterprise Technology & Operations',
      domain: 'meridian-demo.example',
      settings: {
        aiGroundingStrict: true,
        aiAdvisoryDisclaimer:
          'AI-generated analytics, learning feedback, and workforce recommendations are decision-support tools only. Final HR, grading, and talent decisions require authorized human review.',
        defaultPassingScore: 75,
        demoModeEnabled: true,
        activeAiModel: 'gemini-4-hydrogen',
      },
      isDemo: true,
    })
    .returning();
  const orgId = org.id;

  // 3. Demo Users (one representative per RBAC role for seamless Demo Role switching)
  const demoUsersSeed = [
    {
      uid: 'demo-super-admin',
      email: 'super.admin@meridian-demo.example',
      displayName: 'Elena Vance [DEMO]',
      activeRole: 'SUPER_ADMIN',
    },
    {
      uid: 'demo-org-admin',
      email: 'ld.director@meridian-demo.example',
      displayName: 'Marcus Chen [DEMO]',
      activeRole: 'ORG_ADMIN',
    },
    {
      uid: 'demo-trainer',
      email: 'instructor.lead@meridian-demo.example',
      displayName: 'Dr. Priya Nair [DEMO]',
      activeRole: 'TRAINER',
    },
    {
      uid: 'demo-learner',
      email: 'emp.10001@meridian-demo.example',
      displayName: 'Daniel Lindqvist [DEMO]',
      activeRole: 'LEARNER',
    },
    {
      uid: 'demo-support-agent',
      email: 'support.desk@meridian-demo.example',
      displayName: 'Claire Moreau [DEMO]',
      activeRole: 'SUPPORT_AGENT',
    },
  ];

  const insertedDemoUsers = await db
    .insert(users)
    .values(
      demoUsersSeed.map((u) => ({
        ...u,
        organizationId: orgId,
        isDemo: true,
      }))
    )
    .onConflictDoUpdate({
      target: users.uid,
      set: { organizationId: orgId },
    })
    .returning();

  await db.insert(userRoles).values(
    insertedDemoUsers.map((u) => ({
      userId: u.id,
      roleId: roleMap[u.activeRole] ?? roleMap.LEARNER,
      organizationId: orgId,
    }))
  );

  // 4. 5 Departments
  const deptSeed = [
    { name: 'Engineering & Cloud', code: 'ENG', headName: 'Sora Takahashi', budgetHours: 48 },
    { name: 'Global Operations', code: 'OPS', headName: 'Henrik Solberg', budgetHours: 36 },
    { name: 'Enterprise Finance', code: 'FIN', headName: 'Nadia Al-Mansoor', budgetHours: 40 },
    { name: 'People & Talent', code: 'HR', headName: 'Marcus Chen', budgetHours: 42 },
    { name: 'Client Solutions', code: 'CSL', headName: 'Tariq Haddad', budgetHours: 38 },
  ];

  const insertedDepts = await db
    .insert(departments)
    .values(deptSeed.map((d) => ({ ...d, organizationId: orgId, isDemo: true })))
    .returning();

  // 5. 10 Job Positions (2 per department)
  const positionSeed = [
    { deptIdx: 0, title: 'Cloud Systems Architect', level: 'L5 Senior', description: 'Designs resilient multi-region infrastructure and security controls.' },
    { deptIdx: 0, title: 'Platform Reliability Engineer', level: 'L4 Mid-Senior', description: 'Maintains telemetry, CI/CD pipelines, and production SLAs.' },
    { deptIdx: 1, title: 'Regional Operations Manager', level: 'L5 Manager', description: 'Oversees cross-border fulfillment and service continuity.' },
    { deptIdx: 1, title: 'Supply Chain Analyst', level: 'L3 Specialist', description: 'Monitors vendor SLAs, logistics throughput, and operational KPIs.' },
    { deptIdx: 2, title: 'Corporate Controller', level: 'L6 Director', description: 'Governs statutory reporting, internal controls, and audit readiness.' },
    { deptIdx: 2, title: 'FP&A Senior Associate', level: 'L4 Analyst', description: 'Builds capital allocation models and quarterly variance forecasts.' },
    { deptIdx: 3, title: 'L&D Program Partner', level: 'L4 Partner', description: 'Designs enterprise capability curricula and workforce skill matrices.' },
    { deptIdx: 3, title: 'HR Compliance Specialist', level: 'L3 Specialist', description: 'Ensures global labor policy adherence and mandatory training compliance.' },
    { deptIdx: 4, title: 'Enterprise Account Executive', level: 'L5 Lead', description: 'Drives strategic B2B client partnerships and value realization.' },
    { deptIdx: 4, title: 'Solutions Implementation Lead', level: 'L4 Lead', description: 'Leads enterprise onboarding, technical workshops, and client enablement.' },
  ];

  const insertedPositions = await db
    .insert(jobPositions)
    .values(
      positionSeed.map((p) => ({
        organizationId: orgId,
        departmentId: insertedDepts[p.deptIdx].id,
        title: p.title,
        level: p.level,
        description: p.description,
        isDemo: true,
      }))
    )
    .returning();

  // 6. 1,250 Synthetic Employees
  // Distribution: ENG 320, OPS 300, FIN 200, HR 150, CSL 280 = 1,250
  const deptDistribution = [
    { deptIdx: 0, count: 320 },
    { deptIdx: 1, count: 300 },
    { deptIdx: 2, count: 200 },
    { deptIdx: 3, count: 150 },
    { deptIdx: 4, count: 280 },
  ];

  const learnerUser = insertedDemoUsers.find((u) => u.activeRole === 'LEARNER');
  const trainerUser = insertedDemoUsers.find((u) => u.activeRole === 'TRAINER');

  const employeeRows: Array<typeof employees.$inferInsert> = [];
  let empCounter = 10001;
  for (const dist of deptDistribution) {
    const dept = insertedDepts[dist.deptIdx];
    const deptPositions = insertedPositions.filter((p) => p.departmentId === dept.id);
    for (let i = 0; i < dist.count; i++) {
      const idx = empCounter - 10001;
      const isPrimaryDemoLearner = idx === 0;
      const isPrimaryDemoTrainer = idx === 1;
      const fName = isPrimaryDemoLearner
        ? 'Daniel'
        : isPrimaryDemoTrainer
          ? 'Priya'
          : FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
      const lName = isPrimaryDemoLearner
        ? 'Lindqvist'
        : isPrimaryDemoTrainer
          ? 'Nair'
          : LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
      const pos = deptPositions[i % deptPositions.length];
      const group = EMPLOYMENT_GROUPS[i % EMPLOYMENT_GROUPS.length];
      const certCount = Math.floor(rand() * 3);
      const certs: string[] = [];
      for (let c = 0; c < certCount; c++) {
        certs.push(CERTIFICATIONS_POOL[(idx + c) % CERTIFICATIONS_POOL.length]);
      }
      const year = 2018 + (idx % 8);
      const month = String(1 + (idx % 12)).padStart(2, '0');
      const day = String(1 + (idx % 26)).padStart(2, '0');

      employeeRows.push({
        organizationId: orgId,
        userId: isPrimaryDemoLearner
          ? learnerUser?.id ?? null
          : isPrimaryDemoTrainer
            ? trainerUser?.id ?? null
            : null,
        employeeCode: `EMP-${empCounter}`,
        fullName: `${fName} ${lName} [DEMO]`,
        email: `emp.${empCounter}@meridian-demo.example`,
        departmentId: dept.id,
        jobPositionId: pos.id,
        employmentGroup: group,
        hireDate: `${year}-${month}-${day}`,
        status: idx % 45 === 0 ? 'On Leave' : 'Active',
        certifications: certs,
        experienceYears: Number((1.5 + (idx % 12) * 0.8).toFixed(1)),
        isDemo: true,
      });
      empCounter++;
    }
  }

  await insertInChunks(employees, employeeRows, 400);
  const insertedEmployees = await db
    .select()
    .from(employees)
    .where(eq(employees.organizationId, orgId));

  // 7. 15 Training Programs (Courses)
  const trainerEmp = insertedEmployees[1];
  const courseSeed = [
    {
      title: 'Zero-Trust Cloud Security Architecture',
      description: 'Enterprise identity perimeters, least-privilege IAM policies, and encrypted service-to-service communication across Cloud SQL and Kubernetes.',
      category: 'Cybersecurity & Compliance',
      deptIdx: 0,
      posIdx: 0,
      durationMinutes: 240,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-10 10:00 UTC',
    },
    {
      title: 'Production Observability & SRE Foundations',
      description: 'SLOs, error budgets, incident command workflows, and automated post-mortem governance for distributed services.',
      category: 'Cloud & Systems Architecture',
      deptIdx: 0,
      posIdx: 1,
      durationMinutes: 180,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-12 14:00 UTC',
    },
    {
      title: 'Enterprise Data Governance & Privacy by Design',
      description: 'Tenant isolation patterns, PII classification, retention schedules, and cross-border regulatory controls.',
      category: 'Data Governance & Analytics',
      deptIdx: 0,
      posIdx: 0,
      durationMinutes: 150,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-15 09:30 UTC',
    },
    {
      title: 'Global Supply Chain Resilience & Risk Playbook',
      description: 'Contingency routing, vendor SLA scorecards, and disruption recovery protocols for multi-region operations.',
      category: 'Operational Excellence',
      deptIdx: 1,
      posIdx: 2,
      durationMinutes: 210,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-11 13:00 UTC',
    },
    {
      title: 'Lean Process Optimization & Throughput Analytics',
      description: 'Bottleneck identification, cycle-time reduction, and statistical process control across regional hubs.',
      category: 'Operational Excellence',
      deptIdx: 1,
      posIdx: 3,
      durationMinutes: 165,
      hasEffectivenessData: false,
      nextSessionDate: '2026-12-18 11:00 UTC',
    },
    {
      title: 'IFRS & Internal Financial Controls Workshop',
      description: 'Quarterly close controls, segregation of duties, revenue recognition, and audit trail verification.',
      category: 'Financial & Risk Acumen',
      deptIdx: 2,
      posIdx: 4,
      durationMinutes: 195,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-14 15:00 UTC',
    },
    {
      title: 'Capital Allocation & Scenario Forecasting',
      description: 'Sensitivity modeling, unit-economics benchmarking, and executive board financial storytelling.',
      category: 'Financial & Risk Acumen',
      deptIdx: 2,
      posIdx: 5,
      durationMinutes: 140,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-19 10:00 UTC',
    },
    {
      title: 'Competency-Based Workforce Planning',
      description: 'Building role-level skill matrices, closing critical capability deficits, and aligning L&D budgets to strategy.',
      category: 'Leadership & Strategy',
      deptIdx: 3,
      posIdx: 6,
      durationMinutes: 160,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-09 16:00 UTC',
    },
    {
      title: 'Workplace Ethics, Anti-Harassment & Global Labor Standards',
      description: 'Mandatory annual certification covering workplace conduct, fair evaluation, and escalation channels.',
      category: 'Cybersecurity & Compliance',
      deptIdx: 3,
      posIdx: 7,
      durationMinutes: 90,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-08 09:00 UTC',
    },
    {
      title: 'Responsible AI Governance & Human-in-the-Loop Policy',
      description: 'Meridian corporate policy on AI decision-support, data non-training guarantees, bias auditing, and human accountability.',
      category: 'AI Literacy & Ethics',
      deptIdx: 3,
      posIdx: 6,
      durationMinutes: 120,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-16 14:30 UTC',
    },
    {
      title: 'Strategic Enterprise Discovery & Value Mapping',
      description: 'Executive stakeholder alignment, ROI quantification, and multi-year transformation roadmaps.',
      category: 'Stakeholder Communication',
      deptIdx: 4,
      posIdx: 8,
      durationMinutes: 180,
      hasEffectivenessData: true,
      nextSessionDate: '2026-12-17 12:00 UTC',
    },
    {
      title: 'Enterprise Onboarding & Change Enablement',
      description: 'Structuring 90-day customer rollout plans, executive steering reviews, and adoption telemetry.',
      category: 'Stakeholder Communication',
      deptIdx: 4,
      posIdx: 9,
      durationMinutes: 150,
      hasEffectivenessData: false,
      nextSessionDate: '2026-12-21 15:00 UTC',
    },
    {
      title: 'Applied SQL & Workforce Analytics Reporting',
      description: 'Deterministic KPI calculation, cohort segmentation, and building reproducible executive briefings.',
      category: 'Data Governance & Analytics',
      deptIdx: 0,
      posIdx: 1,
      durationMinutes: 200,
      hasEffectivenessData: false,
      nextSessionDate: '2026-12-22 11:00 UTC',
    },
    {
      title: 'Executive Leadership & Cross-Functional Alignment',
      description: 'Decision frameworks for directors and managers leading distributed global teams.',
      category: 'Leadership & Strategy',
      deptIdx: 1,
      posIdx: 2,
      durationMinutes: 240,
      hasEffectivenessData: false,
      nextSessionDate: '2026-12-23 13:00 UTC',
    },
    {
      title: 'Generative AI Productivity for Enterprise Teams',
      description: 'Grounded prompting with internal knowledge bases, verification checklists, and confidential data handling.',
      category: 'AI Literacy & Ethics',
      deptIdx: 4,
      posIdx: 9,
      durationMinutes: 110,
      hasEffectivenessData: false,
      nextSessionDate: '2026-12-24 10:30 UTC',
    },
  ];

  const insertedCourses = await db
    .insert(courses)
    .values(
      courseSeed.map((c) => ({
        organizationId: orgId,
        title: c.title,
        description: c.description,
        category: c.category,
        instructorId: trainerEmp.id,
        instructorName: 'Dr. Priya Nair [DEMO]',
        learningObjectives: [
          `Apply Meridian enterprise standards for ${c.category.toLowerCase()}.`,
          'Demonstrate mastery through scenario-based evaluation and rubric review.',
          'Document compliance and operational readiness in team workflows.',
        ],
        targetAudience: `${insertedDepts[c.deptIdx].name} · ${insertedPositions[c.posIdx].title}`,
        targetDepartmentId: insertedDepts[c.deptIdx].id,
        targetJobPositionId: insertedPositions[c.posIdx].id,
        durationMinutes: c.durationMinutes,
        completionRequirement: 'Complete all core materials and pass the final assessment with >= 75%.',
        passingScore: 75,
        status: 'Published',
        nextSessionDate: c.nextSessionDate,
        isDemo: true,
      }))
    )
    .returning();

  // 8. Course Materials (grounded contentText for AI Learning Assistant RAG)
  const materialRows: Array<typeof courseMaterials.$inferInsert> = [];
  for (let i = 0; i < insertedCourses.length; i++) {
    const course = insertedCourses[i];
    materialRows.push({
      organizationId: orgId,
      courseId: course.id,
      title: `${course.title} — Official Policy & Study Guide (PDF)`,
      materialType: 'PDF',
      url: `https://intranet.meridian-demo.example/docs/course-${course.id}-guide.pdf`,
      summary: `Primary approved reference manual covering core frameworks, compliance thresholds, and operational checklists for ${course.title}.`,
      contentText: `MERIDIAN GLOBAL HOLDINGS — APPROVED LEARNING DOCUMENT (${course.title}).
Section 1: Core Principles. All teams operating under ${course.category} must enforce verifiable audit trails, role-based least privilege, and deterministic validation before production rollout.
Section 2: Passing Standards. The mandatory assessment passing threshold for ${course.title} is 75%. Learners have up to 3 attempts and must review all required modules before certification.
Section 3: Governance & Escalation. Any discrepancy or exception requires formal sign-off from the Department Head (${insertedDepts[i % 5].headName}) and Organization L&D Administration. AI tools may summarize these materials and draft practice questions, but AI scores never automate promotion, compensation, or termination decisions.`,
      allowedRoles: ['SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER', 'LEARNER'],
      sortOrder: 1,
      isDemo: true,
    });
    materialRows.push({
      organizationId: orgId,
      courseId: course.id,
      title: `${course.title} — Executive Walkthrough Seminar (Video)`,
      materialType: 'Video',
      url: `https://media.meridian-demo.example/seminars/course-${course.id}.mp4`,
      summary: `45-minute recorded seminar led by Dr. Priya Nair walking through real enterprise case studies and implementation pitfalls.`,
      contentText: `TRANSCRIPT EXCERPT (${course.title} Seminar): Welcome to the Meridian practical seminar. Key takeaway one: always distinguish measured baseline metrics from forward-looking projections. Key takeaway two: document every competency review inside the shared Workforce Portal so L&D can track skill gap closure accurately.`,
      allowedRoles: ['SUPER_ADMIN', 'ORG_ADMIN', 'TRAINER', 'LEARNER'],
      sortOrder: 2,
      isDemo: true,
    });
  }
  await db.insert(courseMaterials).values(materialRows);

  // 9. Learning Paths (4 structured paths)
  await db.insert(learningPaths).values([
    {
      organizationId: orgId,
      title: 'Cloud Security & Platform Reliability Track',
      description: 'Mandatory technical progression for Engineering & Cloud architects and SREs covering zero-trust perimeters, observability, and data privacy.',
      targetDepartmentId: insertedDepts[0].id,
      targetJobPositionId: insertedPositions[0].id,
      competencyFocus: 'Cloud & Systems Architecture · Cybersecurity & Compliance',
      estimatedHours: 12.5,
      courseIds: [insertedCourses[0].id, insertedCourses[1].id, insertedCourses[2].id, insertedCourses[12].id],
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'Global Operations Leadership Pathway',
      description: 'Equips regional managers and supply chain analysts with resilience playbooks, lean analytics, and executive alignment.',
      targetDepartmentId: insertedDepts[1].id,
      targetJobPositionId: insertedPositions[2].id,
      competencyFocus: 'Operational Excellence · Leadership & Strategy',
      estimatedHours: 10.2,
      courseIds: [insertedCourses[3].id, insertedCourses[4].id, insertedCourses[13].id],
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'Responsible AI & Enterprise Governance Certification',
      description: 'Cross-functional credential required for L&D partners, managers, and technical leads deploying AI decision-support tools.',
      targetDepartmentId: insertedDepts[3].id,
      targetJobPositionId: insertedPositions[6].id,
      competencyFocus: 'AI Literacy & Ethics · Data Governance & Analytics',
      estimatedHours: 6.5,
      courseIds: [insertedCourses[9].id, insertedCourses[8].id, insertedCourses[14].id],
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'Enterprise Finance & Client Advisory Core',
      description: 'Combines financial control rigor, scenario modeling, and executive client value storytelling.',
      targetDepartmentId: insertedDepts[2].id,
      targetJobPositionId: insertedPositions[4].id,
      competencyFocus: 'Financial & Risk Acumen · Stakeholder Communication',
      estimatedHours: 8.5,
      courseIds: [insertedCourses[5].id, insertedCourses[6].id, insertedCourses[10].id],
      isDemo: true,
    },
  ]);

  // 10. 8 Competency Categories (16 Competencies)
  const compSeed = [
    { name: 'Zero-Trust Cloud Security', category: 'Cloud & Systems Architecture', description: 'Designing segmented cloud networks, IAM least privilege, and encrypted services.' },
    { name: 'Production Site Reliability', category: 'Cloud & Systems Architecture', description: 'Defining SLOs, automated alerting, and resilient disaster recovery.' },
    { name: 'Enterprise Data Governance', category: 'Data Governance & Analytics', description: 'Enforcing tenant isolation, data lineage, and privacy compliance.' },
    { name: 'Workforce & Operational SQL', category: 'Data Governance & Analytics', description: 'Analyzing tabular metrics accurately with deterministic validation.' },
    { name: 'Strategic Workforce Planning', category: 'Leadership & Strategy', description: 'Forecasting talent capabilities and prioritizing L&D investments.' },
    { name: 'Cross-Functional Alignment', category: 'Leadership & Strategy', description: 'Driving clear accountability across distributed departments.' },
    { name: 'Supply Chain Contingency', category: 'Operational Excellence', description: 'Managing multi-vendor risk and operational continuity protocols.' },
    { name: 'Lean Throughput Optimization', category: 'Operational Excellence', description: 'Eliminating workflow bottlenecks with measurable cycle-time KPIs.' },
    { name: 'Internal Financial Controls', category: 'Financial & Risk Acumen', description: 'Ensuring IFRS accuracy, audit readiness, and risk mitigation.' },
    { name: 'Capital Scenario Modeling', category: 'Financial & Risk Acumen', description: 'Evaluating investment trade-offs and departmental ROI.' },
    { name: 'ISO 27001 & Compliance', category: 'Cybersecurity & Compliance', description: 'Applying regulatory security standards and incident escalation.' },
    { name: 'Global Labor & Ethics Policy', category: 'Cybersecurity & Compliance', description: 'Upholding workplace conduct and anti-discrimination governance.' },
    { name: 'Responsible AI Governance', category: 'AI Literacy & Ethics', description: 'Applying human-in-the-loop oversight and grounded document retrieval.' },
    { name: 'Grounded Prompt Engineering', category: 'AI Literacy & Ethics', description: 'Validating AI outputs against authorized corporate documentation.' },
    { name: 'Executive Value Discovery', category: 'Stakeholder Communication', description: 'Aligning enterprise solutions to measurable client business outcomes.' },
    { name: 'Structured Change Enablement', category: 'Stakeholder Communication', description: 'Guiding teams through software and process adoption milestones.' },
  ];

  const insertedComps = await db
    .insert(competencies)
    .values(compSeed.map((c) => ({ ...c, organizationId: orgId, isDemo: true })))
    .returning();

  // Map job competencies
  const jobCompRows: Array<typeof jobCompetencies.$inferInsert> = [];
  for (let pIdx = 0; pIdx < insertedPositions.length; pIdx++) {
    const pos = insertedPositions[pIdx];
    for (let k = 0; k < 4; k++) {
      const comp = insertedComps[(pIdx * 2 + k) % insertedComps.length];
      jobCompRows.push({
        organizationId: orgId,
        jobPositionId: pos.id,
        departmentId: pos.departmentId,
        competencyId: comp.id,
        requiredLevel: 4,
        targetScore: 82 + (k % 2) * 4,
        isDemo: true,
      });
    }
  }
  await db.insert(jobCompetencies).values(jobCompRows);

  // Employee competencies for all 1,250 employees (3 competencies each = 3,750 rows)
  // Intentionally create realistic gaps: e.g. AI Literacy & Cloud Security have larger gaps in Operations/Finance
  const empCompRows: Array<typeof employeeCompetencies.$inferInsert> = [];
  for (let eIdx = 0; eIdx < insertedEmployees.length; eIdx++) {
    const emp = insertedEmployees[eIdx];
    const deptIndex = insertedDepts.findIndex((d) => d.id === emp.departmentId);
    for (let k = 0; k < 3; k++) {
      const comp = insertedComps[(deptIndex * 3 + k) % insertedComps.length];
      const targetScore = 84;
      // Vary actual score by dept & competency to generate authentic Skills Gap rankings
      const baseOffset = deptIndex === 1 ? -19 : deptIndex === 4 ? -14 : deptIndex === 2 ? -10 : -7;
      const variance = Math.floor((rand() - 0.35) * 18);
      const actualScore = Math.max(38, Math.min(98, targetScore + baseOffset + variance));
      const currentLevel = actualScore >= 85 ? 5 : actualScore >= 75 ? 4 : actualScore >= 60 ? 3 : 2;
      empCompRows.push({
        organizationId: orgId,
        employeeId: emp.id,
        competencyId: comp.id,
        currentLevel,
        actualScore,
        targetScore,
        isDemo: true,
      });
    }
  }
  await insertInChunks(employeeCompetencies, empCompRows, 400);

  // 11. Assessments & Questions
  const insertedAssessments = await db
    .insert(assessments)
    .values(
      insertedCourses.map((c, idx) => ({
        organizationId: orgId,
        courseId: c.id,
        title: `${c.title} — Mastery Assessment`,
        assessmentType: idx % 3 === 0 ? 'Case Evaluation' : 'Final Exam',
        passingScore: 75,
        timeLimitMinutes: 30,
        aiGenerated: idx === 14,
        approvedByTrainer: idx !== 14,
        approvedByName: idx !== 14 ? 'Dr. Priya Nair [DEMO]' : null,
        status: idx === 14 ? 'Pending Approval' : 'Published',
        rubricSummary: 'Evaluates policy comprehension (40%), scenario judgment (40%), and audit documentation accuracy (20%).',
        isDemo: true,
      }))
    )
    .returning();

  const questionRows: Array<typeof assessmentQuestions.$inferInsert> = [];
  for (let aIdx = 0; aIdx < insertedAssessments.length; aIdx++) {
    const assm = insertedAssessments[aIdx];
    const course = insertedCourses[aIdx];
    questionRows.push(
      {
        organizationId: orgId,
        assessmentId: assm.id,
        questionType: 'MCQ',
        prompt: `According to the official Meridian policy guide for "${course.title}", what is the mandatory minimum passing score required for certification?`,
        options: ['65%', '70%', '75%', '90%'],
        correctAnswer: '75%',
        rubric: 'Exact match with corporate LMS passing threshold policy (75%).',
        points: 25,
        aiGenerated: aIdx === 14,
        approved: aIdx !== 14,
        sortOrder: 1,
        isDemo: true,
      },
      {
        organizationId: orgId,
        assessmentId: assm.id,
        questionType: 'MCQ',
        prompt: `Under Meridian governance rules for ${course.category}, which principle applies to AI-assisted scoring and workforce evaluations?`,
        options: [
          'AI scores automatically trigger employee promotion or termination',
          'AI outputs are decision-support only and require authorized human review',
          'AI outputs replace trainer verification on published exams',
          'External unverified models can bypass tenant isolation',
        ],
        correctAnswer: 'AI outputs are decision-support only and require authorized human review',
        rubric: 'Demonstrates understanding of human-in-the-loop governance and non-automated employment safeguards.',
        points: 25,
        aiGenerated: aIdx === 14,
        approved: aIdx !== 14,
        sortOrder: 2,
        isDemo: true,
      },
      {
        organizationId: orgId,
        assessmentId: assm.id,
        questionType: 'Case',
        prompt: `Case Scenario: A regional team requests an exception to standard ${course.category} documentation controls ahead of a quarter-end audit. Outline the verification and escalation steps required before granting approval.`,
        options: [],
        correctAnswer: 'Document the exception scope, require formal Department Head and L&D Administration sign-off, verify compensating controls, and record the decision in the audit trail.',
        rubric: 'Full credit (50 pts) identifies compensating controls, dual sign-off (Department Head + Admin), and audit trail logging.',
        points: 50,
        aiGenerated: aIdx === 14,
        approved: aIdx !== 14,
        sortOrder: 3,
        isDemo: true,
      }
    );
  }
  await insertInChunks(assessmentQuestions, questionRows, 400);

  // 12. Enrollments, Progress, Training Records & Assessment Results across all 1,250 employees
  // Department completion targets: ENG 83%, FIN 77%, HR 80%, CSL 69%, OPS 59%
  const deptCompletionRate = [0.83, 0.59, 0.77, 0.80, 0.69];
  const enrollmentRows: Array<typeof courseEnrollments.$inferInsert> = [];
  const enrollmentMeta: Array<{
    employeeId: number;
    courseId: number;
    departmentId: number;
    status: string;
    progressPercent: number;
    hoursSpent: number;
    courseIdx: number;
  }> = [];

  for (let eIdx = 0; eIdx < insertedEmployees.length; eIdx++) {
    const emp = insertedEmployees[eIdx];
    const deptIdx = insertedDepts.findIndex((d) => d.id === emp.departmentId);
    const targetRate = deptCompletionRate[deptIdx] ?? 0.72;

    for (let k = 0; k < 3; k++) {
      // First course aligns to department, second to compliance/AI, third cross-functional
      const courseIdx =
        k === 0
          ? (deptIdx * 3) % insertedCourses.length
          : k === 1
            ? (8 + (eIdx % 3)) % insertedCourses.length
            : (eIdx + k * 4) % insertedCourses.length;
      const course = insertedCourses[courseIdx];

      const roll = rand();
      const status =
        eIdx === 0 && k === 2
          ? 'In Progress'
          : roll < targetRate
            ? 'Completed'
            : roll < targetRate + 0.19
              ? 'In Progress'
              : 'Not Started';

      const progressPercent =
        status === 'Completed'
          ? 100
          : status === 'In Progress'
            ? 35 + Math.floor(rand() * 50)
            : 0;
      const hoursSpent = Number(
        ((course.durationMinutes / 60) * (progressPercent / 100)).toFixed(2)
      );

      enrollmentRows.push({
        organizationId: orgId,
        courseId: course.id,
        employeeId: emp.id,
        assignedBy: 'Marcus Chen [DEMO]',
        dueDate: '2026-12-20',
        status,
        completedAt: status === 'Completed' ? new Date('2026-11-18T10:00:00Z') : null,
        isDemo: true,
      });

      enrollmentMeta.push({
        employeeId: emp.id,
        courseId: course.id,
        departmentId: emp.departmentId,
        status,
        progressPercent,
        hoursSpent,
        courseIdx,
      });
    }
  }

  await insertInChunks(courseEnrollments, enrollmentRows, 400);
  const insertedEnrollments = await db
    .select()
    .from(courseEnrollments)
    .where(eq(courseEnrollments.organizationId, orgId));

  const progressRows: Array<typeof learningProgress.$inferInsert> = [];
  const trainingRecordRows: Array<typeof trainingRecords.$inferInsert> = [];
  const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

  for (let i = 0; i < insertedEnrollments.length; i++) {
    const enr = insertedEnrollments[i];
    const meta = enrollmentMeta[i];
    progressRows.push({
      organizationId: orgId,
      enrollmentId: enr.id,
      employeeId: meta.employeeId,
      courseId: meta.courseId,
      progressPercent: meta.progressPercent,
      hoursSpent: meta.hoursSpent,
      completedMaterialIds: [],
      isDemo: true,
    });

    if (meta.status === 'Completed' || (meta.status === 'In Progress' && i % 3 === 0)) {
      const mStr = months[i % months.length];
      const day = String(1 + (i % 26)).padStart(2, '0');
      const hasEff = courseSeed[meta.courseIdx].hasEffectivenessData;
      const pre = hasEff ? Math.round(52 + rand() * 18) : null;
      const post =
        hasEff && meta.status === 'Completed' && pre !== null
          ? Math.min(99, Math.round(pre + 14 + rand() * 16))
          : null;

      trainingRecordRows.push({
        organizationId: orgId,
        employeeId: meta.employeeId,
        courseId: meta.courseId,
        departmentId: meta.departmentId,
        completionDate: `${mStr}-${day}`,
        attendanceStatus: meta.status === 'Completed' ? 'Attended' : 'Partial',
        learningHours: meta.hoursSpent,
        preTestScore: pre,
        postTestScore: post,
        isDemo: true,
      });
    }
  }

  await insertInChunks(learningProgress, progressRows, 400);
  await insertInChunks(trainingRecords, trainingRecordRows, 400);

  // Create Assessment Submissions & Results for a realistic subset (~1,800 completions)
  const submissionRows: Array<typeof assessmentSubmissions.$inferInsert> = [];
  const subMeta: Array<{
    assessmentId: number;
    employeeId: number;
    courseId: number;
    score: number;
  }> = [];

  for (let i = 0; i < insertedEnrollments.length; i++) {
    const meta = enrollmentMeta[i];
    if (meta.status === 'Completed' && i % 2 === 0) {
      const assm = insertedAssessments[meta.courseIdx];
      const score = Math.round(68 + rand() * 30);
      submissionRows.push({
        organizationId: orgId,
        assessmentId: assm.id,
        employeeId: meta.employeeId,
        answers: { q1: '75%', q2: 'AI outputs are decision-support only and require authorized human review' },
        aiDraftFeedback: 'Solid understanding of core compliance requirements; consider citing specific audit sign-off thresholds.',
        reviewerNotes: 'Verified by instructor.',
        status: 'Approved & Graded',
        isDemo: true,
      });
      subMeta.push({
        assessmentId: assm.id,
        employeeId: meta.employeeId,
        courseId: meta.courseId,
        score,
      });
    }
  }

  await insertInChunks(assessmentSubmissions, submissionRows, 400);
  const insertedSubs = await db
    .select()
    .from(assessmentSubmissions)
    .where(eq(assessmentSubmissions.organizationId, orgId));

  const resultRows: Array<typeof assessmentResults.$inferInsert> = insertedSubs.map((sub, idx) => {
    const meta = subMeta[idx];
    return {
      organizationId: orgId,
      submissionId: sub.id,
      assessmentId: meta.assessmentId,
      employeeId: meta.employeeId,
      courseId: meta.courseId,
      score: meta.score,
      maxScore: 100,
      passed: meta.score >= 75,
      gradedBy: 'Dr. Priya Nair [DEMO]',
      isDemo: true,
    };
  });
  await insertInChunks(assessmentResults, resultRows, 400);

  // 13. Support Knowledge Base (8 approved docs)
  await db.insert(supportKnowledgeBase).values([
    {
      organizationId: orgId,
      title: 'Single Sign-On (SSO) & Google Auth Login Troubleshooting',
      category: 'Account and Authentication',
      content: 'Use your corporate Google Workspace account to sign in via the popup flow. If your browser blocks popups, allow popups for the Meridian Portal domain and retry. Never share session tokens or passwords.',
      troubleshootingSteps: [
        'Click "Sign in with Google" on the portal login screen.',
        'Allow browser popups if the authentication window is suppressed.',
        'Verify you are using your corporate email domain.',
        'If an "Account Pending Provisioning" message appears, escalate a ticket under Account and Authentication.',
      ],
      approvedForAi: true,
      updatedBy: 'Marcus Chen [DEMO]',
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'How to Access Assigned Courses & Missing Enrollments',
      category: 'Course Access',
      content: 'Assigned courses appear automatically under Learning Management > Courses and on your Learning Dashboard. Courses in "Draft" or "Archived" state are hidden from learners until published by L&D.',
      troubleshootingSteps: [
        'Open Learning Management > Courses and clear any active category or status filters.',
        'Confirm your department and job position in your Employee Profile.',
        'If a required compliance course is missing past its assignment date, open a Course Access support ticket with the course title.',
      ],
      approvedForAi: true,
      updatedBy: 'Marcus Chen [DEMO]',
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'Course PDF Study Guides & Seminar Video Playback Guide',
      category: 'Learning Materials',
      content: 'Each course provides approved PDF study guides and recorded walkthrough seminars. You can read summaries directly inside the Course Detail Drawer and query the AI Learning Assistant for grounded explanations.',
      troubleshootingSteps: [
        'Open the course and select the Materials tab.',
        'Click "Mark Material Complete" after reviewing a guide to update your learning progress percentage.',
        'If a video link fails to buffer on corporate VPN, switch to the PDF summary or report the broken link to Support.',
      ],
      approvedForAi: true,
      updatedBy: 'Dr. Priya Nair [DEMO]',
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'Assessment Navigation, Passing Scores & Trainer Review Rules',
      category: 'Assessment Issues',
      content: 'Standard Meridian assessments require a minimum passing score of 75%. AI-generated assessments remain in "Pending Approval" until reviewed and approved by an authorized Trainer. Case evaluations may include AI-drafted feedback that is finalized by the instructor.',
      troubleshootingSteps: [
        'Navigate to Learning Management > Assessments.',
        'Ensure all prerequisite course materials are marked complete before starting.',
        'Submit your answers before the timer expires; results appear immediately for MCQ quizzes and after instructor review for case evaluations.',
      ],
      approvedForAi: true,
      updatedBy: 'Dr. Priya Nair [DEMO]',
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'Understanding Competency Gaps & Training Effectiveness Metrics',
      category: 'Learning Materials',
      content: 'Competency Gap is calculated deterministically as Target Competency Score minus Actual Competency Score. Training Effectiveness measures Post-test Score minus Pre-test Score. When pre-test or post-test records are absent, the portal displays "Insufficient Data".',
      troubleshootingSteps: [
        'Open Workforce Analytics > Competency Mapping or Skills Gap Analysis.',
        'Use the top filter bar to isolate a specific department, job position, or course.',
        'Check the "Data Source" column to distinguish measured scores from advisory AI recommendations.',
      ],
      approvedForAi: true,
      updatedBy: 'Marcus Chen [DEMO]',
      isDemo: true,
    },
    {
      organizationId: orgId,
      title: 'Escalating Unresolved Issues to a Human Support Agent',
      category: 'Other Support Requests',
      content: 'When the AI Support Assistant cannot resolve an account, enrollment, or technical issue using approved documentation, click "Escalate to Support Ticket". Your full chat transcript is attached automatically for the support queue.',
      troubleshootingSteps: [
        'Describe the exact error message or course name in AI Support Chat.',
        'Click "Create Support Ticket" in the chat header or assistant escalation card.',
        'Track status transitions (Open, In Progress, Waiting for User, Resolved, Closed) under Customer Services > Support Tickets.',
      ],
      approvedForAi: true,
      updatedBy: 'Claire Moreau [DEMO]',
      isDemo: true,
    },
  ]);

  // 14. Sample Support Tickets & Messages
  const insertedTickets = await db
    .insert(supportTickets)
    .values([
      {
        organizationId: orgId,
        ticketCode: 'TKT-4012',
        userId: learnerUser?.id ?? null,
        requesterName: 'Daniel Lindqvist [DEMO]',
        requesterEmail: 'emp.10001@meridian-demo.example',
        category: 'Course Access',
        subject: 'Unable to launch Zero-Trust Cloud Security final module',
        description: 'Completed the first PDF guide but the seminar video link returns a corporate proxy timeout on EU-West VPN.',
        priority: 'High',
        aiSuggestedPriority: 'High',
        priorityOverridden: false,
        status: 'In Progress',
        assignedAgentName: 'Claire Moreau [DEMO]',
        escalatedFromChat: true,
        isDemo: true,
      },
      {
        organizationId: orgId,
        ticketCode: 'TKT-4013',
        requesterName: 'Henrik Solberg [DEMO]',
        requesterEmail: 'emp.10325@meridian-demo.example',
        category: 'Assessment Issues',
        subject: 'Requesting extension on Supply Chain Resilience Case Evaluation',
        description: 'Regional warehouse audit overlapped with our cohort submission deadline. Need 48-hour window extension.',
        priority: 'Medium',
        aiSuggestedPriority: 'Low',
        priorityOverridden: true,
        status: 'Waiting for User',
        assignedAgentName: 'Claire Moreau [DEMO]',
        escalatedFromChat: false,
        isDemo: true,
      },
      {
        organizationId: orgId,
        ticketCode: 'TKT-4014',
        requesterName: 'Nadia Al-Mansoor [DEMO]',
        requesterEmail: 'emp.10650@meridian-demo.example',
        category: 'Account and Authentication',
        subject: 'New Finance analyst needs SSO role mapping verified',
        description: 'New hire signed in via Google SSO and landed with default Learner permissions instead of seeing Finance onboarding path.',
        priority: 'Urgent',
        aiSuggestedPriority: 'High',
        priorityOverridden: true,
        status: 'Open',
        assignedAgentName: 'Support Queue',
        escalatedFromChat: true,
        isDemo: true,
      },
      {
        organizationId: orgId,
        ticketCode: 'TKT-4010',
        requesterName: 'Tariq Haddad [DEMO]',
        requesterEmail: 'emp.10980@meridian-demo.example',
        category: 'Learning Materials',
        subject: 'Updated PDF slides for Enterprise Value Discovery',
        description: 'Confirmed slide deck v2.1 is now live in the course materials tab.',
        priority: 'Low',
        aiSuggestedPriority: 'Low',
        priorityOverridden: false,
        status: 'Resolved',
        assignedAgentName: 'Claire Moreau [DEMO]',
        escalatedFromChat: false,
        resolvedAt: new Date('2026-12-02T15:30:00Z'),
        isDemo: true,
      },
    ])
    .returning();

  await db.insert(supportMessages).values([
    {
      organizationId: orgId,
      ticketId: insertedTickets[0].id,
      senderRole: 'User',
      senderName: 'Daniel Lindqvist [DEMO]',
      body: 'I finished the PDF policy guide for Zero-Trust Cloud Security, but the seminar video fails to load while connected to EU-West VPN.',
      isDemo: true,
    },
    {
      organizationId: orgId,
      ticketId: insertedTickets[0].id,
      senderRole: 'AI Assistant',
      senderName: 'Meridian AI Support',
      body: 'Based on our approved Learning Materials guide, VPN proxy timeouts on media streams require network allowlisting. I am escalating this ticket with your course details to a Support Agent.',
      isDemo: true,
    },
    {
      organizationId: orgId,
      ticketId: insertedTickets[0].id,
      senderRole: 'Support Agent',
      senderName: 'Claire Moreau [DEMO]',
      body: 'Hi Daniel, I have flagged the CDN mirror for EU-West VPN and enabled direct transcript download in your course drawer while IT refreshes the edge rule.',
      isDemo: true,
    },
    {
      organizationId: orgId,
      ticketId: insertedTickets[2].id,
      senderRole: 'User',
      senderName: 'Nadia Al-Mansoor [DEMO]',
      body: 'Our new FP&A associate authenticated successfully but does not see the Enterprise Finance learning path.',
      isDemo: true,
    },
  ]);

  // 15. Initial Report Exports & Audit Logs
  await db.insert(reportExports).values([
    {
      organizationId: orgId,
      reportName: 'Q4 Executive Workforce Learning & Skills Gap Summary [DEMO]',
      reportType: 'Executive Summary',
      format: 'CSV',
      filters: { department: 'All Departments', dateRange: '2026-07 to 2026-12' },
      generatedBy: 'Marcus Chen [DEMO]',
      rowCount: 1250,
      isDemo: true,
    },
    {
      organizationId: orgId,
      reportName: 'Global Operations Competency Gap Audit [DEMO]',
      reportType: 'Skills Gap Analysis',
      format: 'PDF',
      filters: { department: 'Global Operations', dateRange: '2026-07 to 2026-12' },
      generatedBy: 'Elena Vance [DEMO]',
      rowCount: 300,
      isDemo: true,
    },
  ]);

  await db.insert(auditLogs).values([
    {
      organizationId: orgId,
      actorEmail: 'super.admin@meridian-demo.example',
      actorRole: 'SUPER_ADMIN',
      action: 'DEMO_ENVIRONMENT_SEEDED',
      entityType: 'organization',
      entityId: String(orgId),
      details: 'Initialized Meridian Global Holdings demo dataset with 1,250 synthetic employees, 5 departments, 15 courses, and 8 competency categories.',
    },
    {
      organizationId: orgId,
      actorEmail: 'instructor.lead@meridian-demo.example',
      actorRole: 'TRAINER',
      action: 'AI_ASSESSMENT_DRAFT_CREATED',
      entityType: 'assessment',
      entityId: String(insertedAssessments[14].id),
      details: 'Generated draft assessment for Generative AI Productivity; awaiting mandatory trainer approval before publishing.',
    },
    {
      organizationId: orgId,
      actorEmail: 'support.desk@meridian-demo.example',
      actorRole: 'SUPPORT_AGENT',
      action: 'TICKET_PRIORITY_OVERRIDDEN',
      entityType: 'support_ticket',
      entityId: String(insertedTickets[1].id),
      details: 'Overrode AI suggested priority (Low -> Medium) due to regional warehouse audit overlap.',
    },
  ]);

  return orgId;
}
