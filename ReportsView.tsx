import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Department } from '../types/portal';

interface ReportHistoryRow {
  id: number;
  reportName: string;
  reportType: string;
  format: string;
  generatedBy: string;
  rowCount: number;
  createdAt: string;
  filters: Record<string, string>;
}

export const ReportsView: React.FC = () => {
  const { apiFetch, showToast } = useAuth();
  const [history, setHistory] = useState<ReportHistoryRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [reportType, setReportType] = useState('Executive Summary');
  const [departmentId, setDepartmentId] = useState('');
  const [dateFrom, setDateFrom] = useState('2026-07-01');
  const [dateTo, setDateTo] = useState('2026-12-31');
  const [generating, setGenerating] = useState(false);
  const [previewRows, setPreviewRows] = useState<Array<Record<string, string | number>> | null>(
    null
  );

  const loadReports = useCallback(async () => {
    try {
      const res = await apiFetch<{ history: ReportHistoryRow[]; departments: Department[] }>(
        '/api/reports'
      );
      setHistory(res.history);
      setDepartments(res.departments);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load reports.', 'error');
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const generateAndExport = async (format: 'CSV' | 'PDF') => {
    setGenerating(true);
    try {
      const res = await apiFetch<{
        rows: Array<Record<string, string | number>>;
      }>('/api/reports/export', {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          format,
          departmentId: departmentId ? Number(departmentId) : null,
          dateFrom,
          dateTo,
        }),
      });

      setPreviewRows(res.rows);

      if (format === 'CSV' && res.rows.length > 0) {
        const headers = Object.keys(res.rows[0]);
        const csvLines = [
          headers.join(','),
          ...res.rows.map((r) =>
            headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
          ),
        ];
        const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `meridian-${reportType.toLowerCase().replace(/\s+/g, '-')}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        showToast('CSV report generated and downloaded.');
      } else if (format === 'PDF') {
        showToast('Printable PDF report preview prepared.');
        setTimeout(() => window.print(), 250);
      }

      loadReports();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 no-print">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Learning Reports &amp; Export Center
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate auditable CSV and printable PDF briefings filtered by date and department
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            >
              <option value="Executive Summary">Executive Summary</option>
              <option value="Skills Gap Analysis">Skills Gap Analysis</option>
              <option value="Training Effectiveness">Training Effectiveness</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Department Filter</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            disabled={generating}
            onClick={() => generateAndExport('CSV')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV Report</span>
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => generateAndExport('PDF')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export Printable PDF</span>
          </button>
        </div>
      </div>

      {previewRows && previewRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Generated Report Preview — {reportType}
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {dateFrom} to {dateTo}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  {Object.keys(previewRows[0]).map((col) => (
                    <th key={col} className="py-2 px-3 font-medium">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewRows.map((row, idx) => (
                  <tr key={idx}>
                    {Object.values(row).map((val, cIdx) => (
                      <td key={cIdx} className="py-2 px-3 font-mono text-slate-800 tabular-nums">
                        {String(val)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report Generation History */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 no-print">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-blue-700" />
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Report Generation History
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Report Name</th>
                <th className="py-2 pr-4 font-medium">Format</th>
                <th className="py-2 pr-4 font-medium">Generated By</th>
                <th className="py-2 pr-4 font-medium text-right">Rows</th>
                <th className="py-2 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{h.reportName}</td>
                  <td className="py-2.5 pr-4 font-mono text-blue-700">{h.format}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{h.generatedBy}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{h.rowCount}</td>
                  <td className="py-2.5 text-right font-mono text-slate-500 tabular-nums">
                    {new Date(h.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
