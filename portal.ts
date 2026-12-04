export type RoleCode =
  | 'SUPER_ADMIN'
  | 'ORG_ADMIN'
  | 'TRAINER'
  | 'LEARNER'
  | 'SUPPORT_AGENT';

export type NavViewId =
  | 'overview'
  | 'lms-courses'
  | 'lms-paths'
  | 'lms-assessments'
  | 'lms-assistant'
  | 'analytics-executive'
  | 'analytics-performance'
  | 'analytics-competencies'
  | 'analytics-gaps'
  | 'analytics-insights'
  | 'support-chat'
  | 'support-kb'
  | 'support-tickets'
  | 'employees'
  | 'reports'
  | 'settings-org'
  | 'settings-users'
  | 'settings-roles'
  | 'settings-ai';

export interface PortalUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  organizationId: number;
  organizationName: string;
  activeRole: RoleCode;
  isDemoSession: boolean;
  employeeId: number | null;
  permissions: string[];
}

export interface OrganizationSettings {
  id: number;
  name: string;
  slug: string;
  industry: string;
  domain: string;
  isDemo: boolean;
  settings: {
    aiGroundingStrict: boolean;
    aiAdvisoryDisclaimer: string;
    defaultPassingScore: number;
    demoModeEnabled: boolean;
    activeAiModel: string;
  };
}

export interface PortalNotification {
  id: string;
  title: string;
  category: string;
  targetView: NavViewId;
}

export interface CourseMaterial {
  id: number;
  courseId: number;
  title: string;
  materialType: 'PDF' | 'Document' | 'Video' | 'Guide';
  url: string;
  summary: string;
  contentText: string;
  allowedRoles: string[];
  sortOrder: number;
}

export interface Course {
  id: number;
  title: string;
  description: string;
  category: string;
  instructorName: string;
  learningObjectives: string[];
  targetAudience: string;
  targetDepartmentId: number | null;
  targetJobPositionId: number | null;
  durationMinutes: number;
  completionRequirement: string;
  passingScore: number;
  status: string;
  nextSessionDate: string | null;
  materials: CourseMaterial[];
  myProgress: {
    id: number;
    progressPercent: number;
    hoursSpent: number;
    completedMaterialIds: number[];
  } | null;
}

export interface Department {
  id: number;
  name: string;
  code: string;
  headName: string;
  budgetHours: number;
}

export interface JobPosition {
  id: number;
  departmentId: number;
  title: string;
  level: string;
  description: string;
}

export interface AssessmentQuestion {
  id: number;
  assessmentId: number;
  questionType: 'MCQ' | 'Essay' | 'Case';
  prompt: string;
  options: string[];
  correctAnswer: string;
  rubric: string;
  points: number;
  aiGenerated: boolean;
  approved: boolean;
  sortOrder: number;
}

export interface Assessment {
  id: number;
  courseId: number;
  courseTitle: string;
  title: string;
  assessmentType: string;
  passingScore: number;
  timeLimitMinutes: number;
  aiGenerated: boolean;
  approvedByTrainer: boolean;
  approvedByName: string | null;
  status: string;
  rubricSummary: string;
  questions: AssessmentQuestion[];
}

export interface SupportTicketMessage {
  id: number;
  ticketId: number;
  senderRole: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: number;
  ticketCode: string;
  requesterName: string;
  requesterEmail: string;
  category: string;
  subject: string;
  description: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  aiSuggestedPriority: string | null;
  priorityOverridden: boolean;
  status: 'Open' | 'In Progress' | 'Waiting for User' | 'Resolved' | 'Closed';
  assignedAgentName: string | null;
  escalatedFromChat: boolean;
  createdAt: string;
  resolvedAt: string | null;
  messages: SupportTicketMessage[];
}

export interface KnowledgeArticle {
  id: number;
  title: string;
  category: string;
  content: string;
  troubleshootingSteps: string[];
  approvedForAi: boolean;
  updatedBy: string;
  updatedAt: string;
}
