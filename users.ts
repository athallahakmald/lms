import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { organizations, users } from './schema.ts';

export type RoleCode =
  | 'SUPER_ADMIN'
  | 'ORG_ADMIN'
  | 'TRAINER'
  | 'LEARNER'
  | 'SUPPORT_AGENT';

export const ROLE_DEFINITIONS: Record<
  RoleCode,
  { name: string; description: string; permissions: string[] }
> = {
  SUPER_ADMIN: {
    name: 'Super Administrator',
    description: 'Manages tenants, global system configuration, admins, and system-wide audit logs.',
    permissions: [
      'org:manage',
      'system:configure',
      'users:manage',
      'roles:manage',
      'audit:view',
      'lms:manage',
      'analytics:view',
      'support:manage',
      'employees:manage',
      'reports:export',
    ],
  },
  ORG_ADMIN: {
    name: 'Organization Admin / HR / L&D',
    description: 'Manages employees, departments, courses, competencies, analytics, KB, and support.',
    permissions: [
      'employees:manage',
      'lms:manage',
      'competencies:manage',
      'analytics:view',
      'kb:manage',
      'support:manage',
      'reports:export',
      'audit:view',
    ],
  },
  TRAINER: {
    name: 'Trainer / Instructor',
    description: 'Manages assigned courses, uploads materials, approves AI assessments, and grades learners.',
    permissions: [
      'lms:teach',
      'courses:edit_assigned',
      'materials:upload',
      'assessments:manage',
      'submissions:review',
      'analytics:class_view',
    ],
  },
  LEARNER: {
    name: 'Employee / Learner',
    description: 'Accesses assigned programs, takes assessments, uses AI Learning Assistant, and submits tickets.',
    permissions: [
      'lms:learn',
      'assessments:take',
      'ai_tutor:use',
      'support:create_ticket',
      'profile:view_self',
    ],
  },
  SUPPORT_AGENT: {
    name: 'Support Agent',
    description: 'Manages assigned support tickets, overrides AI priority, responds to users, and escalates issues.',
    permissions: [
      'support:manage',
      'tickets:respond',
      'tickets:override_priority',
      'kb:view',
    ],
  },
};

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  avatarUrl?: string
) {
  try {
    const existingOrgs = await db.select().from(organizations).limit(1);
    const defaultOrgId = existingOrgs[0]?.id ?? 1;

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Enterprise User',
        avatarUrl: avatarUrl || null,
        organizationId: defaultOrgId,
        activeRole: 'ORG_ADMIN',
        isDemo: false,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
          ...(avatarUrl ? { avatarUrl } : {}),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function updateUserActiveRole(uid: string, activeRole: RoleCode) {
  try {
    const result = await db
      .update(users)
      .set({ activeRole })
      .where(eq(users.uid, uid))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in updateUserActiveRole:', error);
    throw new Error('Failed to update user role.', { cause: error });
  }
}
