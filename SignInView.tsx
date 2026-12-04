import React, { useState } from 'react';
import { Building2, ShieldCheck, ArrowRight, Users, BookOpen, BarChart3, Headphones } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { RoleCode } from '../types/portal';

const DEMO_ROLE_OPTIONS: Array<{
  code: RoleCode;
  label: string;
  scope: string;
}> = [
  {
    code: 'ORG_ADMIN',
    label: 'Organization Admin / HR / L&D',
    scope: 'Full workforce analytics, course & competency management, reports, KB, and audit logs.',
  },
  {
    code: 'SUPER_ADMIN',
    label: 'Super Administrator',
    scope: 'Multi-tenant governance, global AI policies, user/role matrix, and system audit trail.',
  },
  {
    code: 'TRAINER',
    label: 'Trainer / Instructor',
    scope: 'Course authoring, material uploads, AI assessment approval, and learner grading.',
  },
  {
    code: 'LEARNER',
    label: 'Employee / Learner',
    scope: 'Assigned courses, learning paths, assessments, AI Learning Assistant, and self-service support.',
  },
  {
    code: 'SUPPORT_AGENT',
    label: 'Support Agent',
    scope: 'Support ticket queue, AI priority override, knowledge base maintenance, and escalations.',
  },
];

export const SignInView: React.FC = () => {
  const { signInWithGoogle, enterDemoMode, loading } = useAuth();
  const [selectedRole, setSelectedRole] = useState<RoleCode>('ORG_ADMIN');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand & Enterprise Architecture Panel */}
      <div className="lg:w-7/12 bg-slate-900 text-white flex flex-col justify-between p-8 lg:p-12 relative overflow-hidden">
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-blue-600 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
              Meridian Enterprise Portal
            </span>
          </div>
          <span className="text-xs font-mono text-slate-300">
            ISO 27001 Aligned · Tenant Isolated
          </span>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-2xl">
          <p className="text-xs font-medium text-blue-300 tracking-wide mb-3">
            Corporate Learning · Workforce Analytics · Internal Support
          </p>
          <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight mb-5">
            Unified AI Corporate Learning &amp; Workforce Management Portal
          </h1>
          <p className="text-slate-300 text-base leading-relaxed mb-8">
            Connect employee skill development, deterministic competency gap reporting, and
            knowledge-grounded platform support inside one audited enterprise workspace.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-800 pt-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
                <BookOpen className="w-4 h-4 text-blue-400" />
                <span>Corporate LMS</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Structured paths, document-grounded RAG tutor, and trainer-approved AI assessments.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span>Workforce Analytics</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Deterministic SQL KPIs, skills gap calculations, and advisory capability briefings.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
                <Headphones className="w-4 h-4 text-blue-400" />
                <span>Support Center</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                KB-grounded troubleshooting chat with seamless escalation to human support queues.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 rounded-lg overflow-hidden border border-slate-800 bg-slate-950 h-44 hidden sm:block">
          <img
            src="/src/assets/images/enterprise_learning_campus_1796406027783.jpg"
            alt="Meridian Global Enterprise Learning Center"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent flex items-end p-4">
            <div className="flex items-center justify-between w-full text-xs text-slate-300">
              <span>Meridian Global Holdings · Demo Dataset Ready</span>
              <span className="font-mono tabular-nums">1,250 Employees · 15 Programs</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication & Demo Entry Panel */}
      <div className="lg:w-5/12 flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Sign in to Portal
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Authenticate with your corporate Google account or launch the synthetic Demo Mode.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => signInWithGoogle()}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4 text-blue-400" />
            <span>{loading ? 'Authenticating...' : 'Sign in with Google Workspace'}</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400 font-medium">OR EXPLORE DEMO DATA</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="border border-slate-200 rounded-lg p-5 bg-slate-50/70 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-700" />
                <span className="text-sm font-semibold text-slate-900">
                  Interactive Demo Mode
                </span>
              </div>
              <span className="text-xs font-mono text-amber-700 font-medium">
                SYNTHETIC DATA
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Pre-populated in Cloud SQL PostgreSQL with 1,250 synthetic employees, 5 departments,
              15 courses, and 8 competency categories. Select an RBAC role to inspect:
            </p>

            <div className="space-y-2">
              {DEMO_ROLE_OPTIONS.map((role) => (
                <label
                  key={role.code}
                  className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
                    selectedRole === role.code
                      ? 'border-blue-700 bg-white'
                      : 'border-slate-200 bg-white/60 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="demoRole"
                    value={role.code}
                    checked={selectedRole === role.code}
                    onChange={() => setSelectedRole(role.code)}
                    className="mt-1 accent-blue-700"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900">{role.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5 leading-snug">{role.scope}</div>
                  </div>
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => enterDemoMode(selectedRole)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>Launch Demo Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            AI outputs in this portal are decision-support tools only and never automatically
            determine employee promotion, compensation, or termination.
          </p>
        </div>
      </div>
    </div>
  );
};
