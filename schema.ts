import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Organizations (Multi-Tenant Isolation Root)
export const organizations = pgTable('organizations', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  industry: text('industry').notNull(),
  domain: text('domain').notNull(),
  settings: jsonb('settings').$type<{
    aiGroundingStrict: boolean;
    aiAdvisoryDisclaimer: string;
    defaultPassingScore: number;
    demoModeEnabled: boolean;
    activeAiModel: string;
  }>().notNull(),
  isDemo: boolean('is_demo').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Users (Linked to Firebase Auth UID)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    activeRole: text('active_role').default('LEARNER').notNull(),
    isDemo: boolean('is_demo').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('users_org_idx').on(table.organizationId)]
);

// 3. Roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // SUPER_ADMIN | ORG_ADMIN | TRAINER | LEARNER | SUPPORT_AGENT
  name: text('name').notNull(),
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. User Roles
export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    roleId: integer('role_id')
      .references(() => roles.id)
      .notNull(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (table) => [index('user_roles_org_idx').on(table.organizationId)]
);

// 5. Departments
export const departments = pgTable(
  'departments',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    name: text('name').notNull(),
    code: text('code').notNull(),
    headName: text('head_name').notNull(),
    budgetHours: integer('budget_hours').default(40).notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('departments_org_idx').on(table.organizationId)]
);

// 6. Job Positions
export const jobPositions = pgTable(
  'job_positions',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    departmentId: integer('department_id')
      .references(() => departments.id)
      .notNull(),
    title: text('title').notNull(),
    level: text('level').notNull(),
    description: text('description').notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('job_positions_org_idx').on(table.organizationId)]
);

// 7. Employees
export const employees = pgTable(
  'employees',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    userId: integer('user_id').references(() => users.id),
    employeeCode: text('employee_code').notNull(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    departmentId: integer('department_id')
      .references(() => departments.id)
      .notNull(),
    jobPositionId: integer('job_position_id')
      .references(() => jobPositions.id)
      .notNull(),
    employmentGroup: text('employment_group').notNull(),
    hireDate: text('hire_date').notNull(),
    status: text('status').default('Active').notNull(),
    certifications: jsonb('certifications').$type<string[]>().notNull(),
    experienceYears: real('experience_years').default(2).notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('employees_org_idx').on(table.organizationId),
    index('employees_dept_idx').on(table.departmentId),
  ]
);

// 8. Courses
export const courses = pgTable(
  'courses',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    instructorId: integer('instructor_id').references(() => employees.id),
    instructorName: text('instructor_name').notNull(),
    learningObjectives: jsonb('learning_objectives').$type<string[]>().notNull(),
    targetAudience: text('target_audience').notNull(),
    targetDepartmentId: integer('target_department_id').references(() => departments.id),
    targetJobPositionId: integer('target_job_position_id').references(() => jobPositions.id),
    durationMinutes: integer('duration_minutes').notNull(),
    completionRequirement: text('completion_requirement').notNull(),
    passingScore: integer('passing_score').default(75).notNull(),
    status: text('status').default('Published').notNull(),
    nextSessionDate: text('next_session_date'),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('courses_org_idx').on(table.organizationId)]
);

// 9. Course Materials
export const courseMaterials = pgTable(
  'course_materials',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id)
      .notNull(),
    title: text('title').notNull(),
    materialType: text('material_type').notNull(), // PDF | Document | Video | Guide
    url: text('url').notNull(),
    summary: text('summary').notNull(),
    contentText: text('content_text').notNull(),
    allowedRoles: jsonb('allowed_roles').$type<string[]>().notNull(),
    sortOrder: integer('sort_order').default(1).notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('course_materials_org_idx').on(table.organizationId),
    index('course_materials_course_idx').on(table.courseId),
  ]
);

// 10. Learning Paths
export const learningPaths = pgTable(
  'learning_paths',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    targetDepartmentId: integer('target_department_id').references(() => departments.id),
    targetJobPositionId: integer('target_job_position_id').references(() => jobPositions.id),
    competencyFocus: text('competency_focus').notNull(),
    estimatedHours: real('estimated_hours').notNull(),
    courseIds: jsonb('course_ids').$type<number[]>().notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('learning_paths_org_idx').on(table.organizationId)]
);

// 11. Course Enrollments
export const courseEnrollments = pgTable(
  'course_enrollments',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id)
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id)
      .notNull(),
    assignedBy: text('assigned_by').notNull(),
    dueDate: text('due_date').notNull(),
    status: text('status').default('Not Started').notNull(),
    enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [
    index('enrollments_org_idx').on(table.organizationId),
    index('enrollments_emp_idx').on(table.employeeId),
  ]
);

// 12. Learning Progress
export const learningProgress = pgTable(
  'learning_progress',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    enrollmentId: integer('enrollment_id')
      .references(() => courseEnrollments.id)
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id)
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id)
      .notNull(),
    progressPercent: integer('progress_percent').default(0).notNull(),
    hoursSpent: real('hours_spent').default(0).notNull(),
    completedMaterialIds: jsonb('completed_material_ids').$type<number[]>().notNull(),
    lastAccessedAt: timestamp('last_accessed_at').defaultNow().notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [
    index('progress_org_idx').on(table.organizationId),
    index('progress_emp_idx').on(table.employeeId),
  ]
);

// 13. Assessments
export const assessments = pgTable(
  'assessments',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id)
      .notNull(),
    title: text('title').notNull(),
    assessmentType: text('assessment_type').notNull(),
    passingScore: integer('passing_score').default(75).notNull(),
    timeLimitMinutes: integer('time_limit_minutes').default(30).notNull(),
    aiGenerated: boolean('ai_generated').default(false).notNull(),
    approvedByTrainer: boolean('approved_by_trainer').default(false).notNull(),
    approvedByName: text('approved_by_name'),
    status: text('status').default('Draft').notNull(), // Draft | Pending Approval | Published
    rubricSummary: text('rubric_summary').notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('assessments_org_idx').on(table.organizationId)]
);

// 14. Assessment Questions
export const assessmentQuestions = pgTable(
  'assessment_questions',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    assessmentId: integer('assessment_id')
      .references(() => assessments.id)
      .notNull(),
    questionType: text('question_type').notNull(), // MCQ | Essay | Case
    prompt: text('prompt').notNull(),
    options: jsonb('options').$type<string[]>().notNull(),
    correctAnswer: text('correct_answer').notNull(),
    rubric: text('rubric').notNull(),
    points: integer('points').default(10).notNull(),
    aiGenerated: boolean('ai_generated').default(false).notNull(),
    approved: boolean('approved').default(false).notNull(),
    sortOrder: integer('sort_order').default(1).notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [index('questions_assessment_idx').on(table.assessmentId)]
);

// 15. Assessment Submissions
export const assessmentSubmissions = pgTable(
  'assessment_submissions',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    assessmentId: integer('assessment_id')
      .references(() => assessments.id)
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id)
      .notNull(),
    answers: jsonb('answers').$type<Record<string, string>>().notNull(),
    aiDraftFeedback: text('ai_draft_feedback'),
    reviewerNotes: text('reviewer_notes'),
    status: text('status').default('Submitted').notNull(),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [index('submissions_org_idx').on(table.organizationId)]
);

// 16. Assessment Results
export const assessmentResults = pgTable(
  'assessment_results',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    submissionId: integer('submission_id')
      .references(() => assessmentSubmissions.id)
      .notNull(),
    assessmentId: integer('assessment_id')
      .references(() => assessments.id)
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id)
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id)
      .notNull(),
    score: real('score').notNull(),
    maxScore: real('max_score').default(100).notNull(),
    passed: boolean('passed').notNull(),
    gradedBy: text('graded_by').notNull(),
    gradedAt: timestamp('graded_at').defaultNow().notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [
    index('results_org_idx').on(table.organizationId),
    index('results_emp_idx').on(table.employeeId),
  ]
);

// 17. Competencies
export const competencies = pgTable(
  'competencies',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('competencies_org_idx').on(table.organizationId)]
);

// 18. Job Competencies
export const jobCompetencies = pgTable(
  'job_competencies',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    jobPositionId: integer('job_position_id')
      .references(() => jobPositions.id)
      .notNull(),
    departmentId: integer('department_id')
      .references(() => departments.id)
      .notNull(),
    competencyId: integer('competency_id')
      .references(() => competencies.id)
      .notNull(),
    requiredLevel: integer('required_level').notNull(),
    targetScore: real('target_score').notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [index('job_comp_org_idx').on(table.organizationId)]
);

// 19. Employee Competencies
export const employeeCompetencies = pgTable(
  'employee_competencies',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id)
      .notNull(),
    competencyId: integer('competency_id')
      .references(() => competencies.id)
      .notNull(),
    currentLevel: integer('current_level').notNull(),
    actualScore: real('actual_score').notNull(),
    targetScore: real('target_score').notNull(),
    assessedAt: timestamp('assessed_at').defaultNow().notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [
    index('emp_comp_org_idx').on(table.organizationId),
    index('emp_comp_emp_idx').on(table.employeeId),
  ]
);

// 20. Training Records (including optional Pre/Post test scores)
export const trainingRecords = pgTable(
  'training_records',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id)
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id)
      .notNull(),
    departmentId: integer('department_id')
      .references(() => departments.id)
      .notNull(),
    completionDate: text('completion_date').notNull(),
    attendanceStatus: text('attendance_status').notNull(), // Attended | Partial | Absent
    learningHours: real('learning_hours').notNull(),
    preTestScore: real('pre_test_score'),
    postTestScore: real('post_test_score'),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('training_rec_org_idx').on(table.organizationId),
    index('training_rec_course_idx').on(table.courseId),
  ]
);

// 21. Support Knowledge Base
export const supportKnowledgeBase = pgTable(
  'support_knowledge_base',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    content: text('content').notNull(),
    troubleshootingSteps: jsonb('troubleshooting_steps').$type<string[]>().notNull(),
    approvedForAi: boolean('approved_for_ai').default(true).notNull(),
    updatedBy: text('updated_by').notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('kb_org_idx').on(table.organizationId)]
);

// 22. Support Tickets
export const supportTickets = pgTable(
  'support_tickets',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    ticketCode: text('ticket_code').notNull(),
    userId: integer('user_id').references(() => users.id),
    requesterName: text('requester_name').notNull(),
    requesterEmail: text('requester_email').notNull(),
    category: text('category').notNull(),
    subject: text('subject').notNull(),
    description: text('description').notNull(),
    priority: text('priority').default('Medium').notNull(),
    aiSuggestedPriority: text('ai_suggested_priority'),
    priorityOverridden: boolean('priority_overridden').default(false).notNull(),
    status: text('status').default('Open').notNull(), // Open | In Progress | Waiting for User | Resolved | Closed
    assignedAgentName: text('assigned_agent_name'),
    escalatedFromChat: boolean('escalated_from_chat').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [index('tickets_org_idx').on(table.organizationId)]
);

// 23. Support Messages
export const supportMessages = pgTable(
  'support_messages',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    ticketId: integer('ticket_id')
      .references(() => supportTickets.id)
      .notNull(),
    senderRole: text('sender_role').notNull(), // User | AI Assistant | Support Agent
    senderName: text('sender_name').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
  },
  (table) => [index('messages_ticket_idx').on(table.ticketId)]
);

// 24. Report Exports History
export const reportExports = pgTable(
  'report_exports',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    reportName: text('report_name').notNull(),
    reportType: text('report_type').notNull(),
    format: text('format').notNull(), // CSV | PDF
    filters: jsonb('filters').$type<Record<string, string>>().notNull(),
    generatedBy: text('generated_by').notNull(),
    rowCount: integer('row_count').default(0).notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('reports_org_idx').on(table.organizationId)]
);

// 25. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    details: text('details').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_org_idx').on(table.organizationId)]
);

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  departments: many(departments),
  employees: many(employees),
  courses: many(courses),
}));

export const coursesRelations = relations(courses, ({ many }) => ({
  materials: many(courseMaterials),
  enrollments: many(courseEnrollments),
  assessments: many(assessments),
}));

export const supportTicketsRelations = relations(supportTickets, ({ many }) => ({
  messages: many(supportMessages),
}));
