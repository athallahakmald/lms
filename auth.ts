import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { auditLogs, employees, organizations, users } from '../db/schema.ts';
import { ensureDemoSeeded } from '../db/seed.ts';
import { getOrCreateUser, ROLE_DEFINITIONS, type RoleCode } from '../db/users.ts';

export interface PortalSessionUser {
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

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  portalUser?: PortalSessionUser;
}

const VALID_ROLES: RoleCode[] = [
  'SUPER_ADMIN',
  'ORG_ADMIN',
  'TRAINER',
  'LEARNER',
  'SUPPORT_AGENT',
];

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const demoOrgId = await ensureDemoSeeded();
    const authHeader = req.headers.authorization;
    const isDemoHeader = req.headers['x-demo-mode'] === 'true';
    const requestedDemoRole = String(req.headers['x-demo-role'] || 'ORG_ADMIN') as RoleCode;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split('Bearer ')[1];
      try {
        const decodedToken = await adminAuth.verifyIdToken(token);
        req.firebaseUser = decodedToken;

        const dbUser = await getOrCreateUser(
          decodedToken.uid,
          decodedToken.email || 'user@meridian.example',
          decodedToken.name,
          decodedToken.picture
        );

        const activeRole = VALID_ROLES.includes(dbUser.activeRole as RoleCode)
          ? (dbUser.activeRole as RoleCode)
          : 'LEARNER';

        const orgRows = await db
          .select()
          .from(organizations)
          .where(eq(organizations.id, dbUser.organizationId))
          .limit(1);

        const empRows = await db
          .select({ id: employees.id })
          .from(employees)
          .where(eq(employees.userId, dbUser.id))
          .limit(1);

        req.portalUser = {
          id: dbUser.id,
          uid: dbUser.uid,
          email: dbUser.email,
          displayName: dbUser.displayName,
          organizationId: dbUser.organizationId,
          organizationName: orgRows[0]?.name ?? 'Meridian Global Holdings',
          activeRole,
          isDemoSession: Boolean(orgRows[0]?.isDemo),
          employeeId: empRows[0]?.id ?? null,
          permissions: ROLE_DEFINITIONS[activeRole].permissions,
        };
        return next();
      } catch (error) {
        console.error('Error verifying Firebase ID token:', error);
        return res.status(401).json({ error: 'Unauthorized: Invalid authentication token.' });
      }
    }

    if (isDemoHeader) {
      const role: RoleCode = VALID_ROLES.includes(requestedDemoRole)
        ? requestedDemoRole
        : 'ORG_ADMIN';

      const demoUsers = await db
        .select()
        .from(users)
        .where(eq(users.organizationId, demoOrgId));

      const matchedUser =
        demoUsers.find((u) => u.activeRole === role && u.isDemo) ?? demoUsers[0];

      const orgRows = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, demoOrgId))
        .limit(1);

      let empId: number | null = null;
      if (matchedUser) {
        const empRows = await db
          .select({ id: employees.id })
          .from(employees)
          .where(eq(employees.userId, matchedUser.id))
          .limit(1);
        empId = empRows[0]?.id ?? null;
      }

      if (!empId) {
        const fallbackEmp = await db
          .select({ id: employees.id })
          .from(employees)
          .where(eq(employees.organizationId, demoOrgId))
          .limit(1);
        empId = fallbackEmp[0]?.id ?? null;
      }

      req.portalUser = {
        id: matchedUser?.id ?? 1,
        uid: matchedUser?.uid ?? `demo-${role.toLowerCase()}`,
        email: matchedUser?.email ?? `demo.${role.toLowerCase()}@meridian-demo.example`,
        displayName: matchedUser?.displayName ?? `${ROLE_DEFINITIONS[role].name} [DEMO]`,
        organizationId: demoOrgId,
        organizationName: orgRows[0]?.name ?? 'Meridian Global Holdings (DEMO DATA)',
        activeRole: role,
        isDemoSession: true,
        employeeId: empId,
        permissions: ROLE_DEFINITIONS[role].permissions,
      };
      return next();
    }

    return res.status(401).json({ error: 'Unauthorized: Sign in or activate Demo Mode.' });
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(500).json({ error: 'Authentication verification failed.' });
  }
};

export const requireRole = (...allowedRoles: RoleCode[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.portalUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.portalUser.activeRole)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
};

export async function logAudit(
  user: PortalSessionUser,
  action: string,
  entityType: string,
  entityId: string | number,
  details: string
) {
  try {
    await db.insert(auditLogs).values({
      organizationId: user.organizationId,
      actorEmail: user.email,
      actorRole: user.activeRole,
      action,
      entityType,
      entityId: String(entityId),
      details,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
