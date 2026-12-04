import React, { useCallback, useEffect, useState } from 'react';
import { Building2, RotateCcw, Shield, Sliders, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { NavViewId, OrganizationSettings } from '../types/portal';

interface SettingsPayload {
  organization: OrganizationSettings;
  roles: Array<{
    id: number;
    code: string;
    name: string;
    description: string;
    permissions: string[];
  }>;
  users: Array<{
    id: number;
    uid: string;
    email: string;
    displayName: string;
    activeRole: string;
    isDemo: boolean;
  }>;
  auditLogs: Array<{
    id: number;
    actorEmail: string;
    actorRole: string;
    action: string;
    entityType: string;
    details: string;
    createdAt: string;
  }>;
}

export const SettingsView: React.FC<{
  activeView: NavViewId;
  onNavigate: (v: NavViewId) => void;
}> = ({ activeView, onNavigate }) => {
  const { apiFetch, showToast, refreshSession } = useAuth();
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [orgName, setOrgName] = useState('');
  const [industry, setIndustry] = useState('');
  const [domain, setDomain] = useState('');
  const [passingScore, setPassingScore] = useState(75);
  const [aiStrict, setAiStrict] = useState(true);
  const [disclaimer, setDisclaimer] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiFetch<SettingsPayload>('/api/settings');
      setData(res);
      setOrgName(res.organization.name);
      setIndustry(res.organization.industry);
      setDomain(res.organization.domain);
      setPassingScore(res.organization.settings.defaultPassingScore);
      setAiStrict(res.organization.settings.aiGroundingStrict);
      setDisclaimer(res.organization.settings.aiAdvisoryDisclaimer);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load settings.', 'error');
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    try {
      await apiFetch('/api/settings/organization', {
        method: 'PATCH',
        body: JSON.stringify({
          name: orgName,
          industry,
          domain,
          settings: {
            ...data.organization.settings,
            defaultPassingScore: passingScore,
            aiGroundingStrict: aiStrict,
            aiAdvisoryDisclaimer: disclaimer,
          },
        }),
      });
      showToast('Organization and AI governance settings saved.');
      await refreshSession();
      loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    try {
      const res = await apiFetch<{ message: string }>('/api/demo/reset', { method: 'POST' });
      showToast(res.message);
      loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Demo reset failed.', 'error');
    }
  };

  if (!data) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Administration &amp; Portal Settings
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tenant configuration, RBAC permission matrix, AI grounding governance, and audit logs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(
            [
              { id: 'settings-org', label: 'Organization' },
              { id: 'settings-users', label: 'Users & Audit' },
              { id: 'settings-roles', label: 'Roles & Permissions' },
              { id: 'settings-ai', label: 'AI Configuration' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onNavigate(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeView === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeView === 'settings-org' && (
        <form
          onSubmit={handleSaveOrg}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 max-w-2xl"
        >
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Organization Profile
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Organization Name</label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Industry Sector</label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Primary Domain</label>
                <input
                  type="text"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Default Passing Score (%)
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Synthetic Demo Dataset</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}

      {activeView === 'settings-users' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Portal User Accounts ({data.users.length})
              </h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Assigned Role</th>
                  <th className="py-2 font-medium">Account Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{u.displayName}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{u.email}</td>
                    <td className="py-2.5 pr-4 font-mono text-blue-700">{u.activeRole}</td>
                    <td className="py-2.5 text-slate-500">
                      {u.isDemo ? 'DEMO DATA' : 'Firebase Authenticated'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Recent Security &amp; Governance Audit Logs
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-medium">Action</th>
                    <th className="py-2 pr-4 font-medium">Actor</th>
                    <th className="py-2 pr-4 font-medium">Details</th>
                    <th className="py-2 font-medium text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4 font-mono text-slate-900">{log.action}</td>
                      <td className="py-2.5 pr-4 text-slate-600">
                        {log.actorEmail} ({log.actorRole})
                      </td>
                      <td className="py-2.5 pr-4 text-slate-700">{log.details}</td>
                      <td className="py-2.5 text-right font-mono text-slate-500 tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeView === 'settings-roles' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Role-Based Access Control (RBAC) Matrix
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.roles.map((r) => (
              <div key={r.id} className="border border-slate-200 rounded-md p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-sm text-slate-900">{r.name}</div>
                  <span className="font-mono text-xs text-blue-700">{r.code}</span>
                </div>
                <p className="text-xs text-slate-600">{r.description}</p>
                <div className="text-[11px] font-mono text-slate-500 pt-1">
                  {r.permissions.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeView === 'settings-ai' && (
        <form
          onSubmit={handleSaveOrg}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 max-w-2xl"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              AI Governance &amp; Grounding Policy
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Gemini API credentials are managed securely server-side. Configure grounding and
            human-in-the-loop safeguards below.
          </p>

          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={aiStrict}
                onChange={(e) => setAiStrict(e.target.checked)}
              />
              <span className="font-medium text-slate-800">
                Enforce strict document-grounded RAG (refuse answers unsupported by approved docs)
              </span>
            </label>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Mandatory AI Advisory Disclaimer
              </label>
              <textarea
                rows={3}
                value={disclaimer}
                onChange={(e) => setDisclaimer(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-medium cursor-pointer"
            >
              {saving ? 'Saving...' : 'Update AI Policy'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
