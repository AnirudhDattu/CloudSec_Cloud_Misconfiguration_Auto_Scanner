// components/Reports.tsx

import React, { useState, useEffect } from "react";
import { getRuns, getFindings, generateReport } from "../services/api";
import { Run, Finding, Severity } from "../types";
import { MOCK_FINDINGS } from "../services/mockData";
import {
  FileText,
  Download,
  Calendar,
  CheckCircle,
  Loader2,
  Eye,
  X,
  Printer,
} from "lucide-react";

interface GeneratedReport {
  id: string;
  run_id: string;
  generatedAt: string;
  findings: Finding[];
  sample?: boolean;
}

const SEVERITY_COLOR: Record<string, string> = {
  [Severity.High]: "#ef4444",
  [Severity.Medium]: "#f97316",
  [Severity.Low]: "#eab308",
  [Severity.Informational]: "#3b82f6",
};

const Reports: React.FC = () => {
  const [runs, setRuns] = useState<Run[]>([]);
  const [selectedRun, setSelectedRun] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [reports, setReports] = useState<GeneratedReport[]>([]);
  const [viewing, setViewing] = useState<GeneratedReport | null>(null);

  useEffect(() => {
    getRuns().then((data) => {
      setRuns(data);
      if (data.length > 0) setSelectedRun(data[data.length - 1].run_id);
    });

    // Seed a sample report so the page has something to show/view immediately
    setReports([
      {
        id: "sample-report-001",
        run_id: "run-20231028-001",
        generatedAt: "2023-10-28T09:15:00Z",
        findings: MOCK_FINDINGS.filter(
          (f) => f.run_id === "run-20231028-001"
        ),
        sample: true,
      },
    ]);
  }, []);

  const handleGenerate = async () => {
    if (!selectedRun) return;
    setGenerating(true);
    try {
      await generateReport(selectedRun);
      const runFindings = await getFindings(selectedRun);
      const report: GeneratedReport = {
        id: `report-${selectedRun}-${Date.now()}`,
        run_id: selectedRun,
        generatedAt: new Date().toISOString(),
        findings: runFindings,
      };
      setTimeout(() => {
        setReports((prev) => [report, ...prev]);
        setGenerating(false);
        setViewing(report);
      }, 1000);
    } catch (e) {
      setGenerating(false);
    }
  };

  return (
    <div className="p-6 md:p-12 flex flex-col items-center h-full overflow-y-auto animate-fade-in">
      <div className="max-w-2xl w-full">
        <div className="text-center mb-12">
          <div className="inline-flex p-4 rounded-full bg-slate-800/50 border border-slate-700 mb-6">
            <FileText size={48} className="text-cyber-cyan" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-3">
            COMPLIANCE REPORTS
          </h2>
          <p className="text-slate-400">
            Generate detailed summaries of security scans for audit and
            remediation tracking.
          </p>
        </div>

        <div className="glass-panel p-8 rounded-xl border border-slate-700 shadow-2xl">
          <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
            Select Scan Run
          </label>
          <div className="relative mb-8">
            <select
              className="w-full bg-slate-900 border border-slate-600 text-white p-4 rounded text-lg focus:border-cyber-cyan focus:outline-none appearance-none"
              value={selectedRun}
              onChange={(e) => setSelectedRun(e.target.value)}
            >
              {runs.map((run) => (
                <option key={run.run_id} value={run.run_id}>
                  {run.run_id} ({new Date(run.timestamp).toLocaleDateString()})
                  - {run.total_findings} Findings
                </option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">
              <Calendar size={20} />
            </div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={generating || !selectedRun}
            className="w-full bg-cyber-cyan hover:bg-cyan-400 text-slate-900 font-bold py-4 rounded transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {generating ? <Loader2 className="animate-spin" /> : <Download />}
            {generating ? "GENERATING REPORT..." : "GENERATE REPORT"}
          </button>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4">
          <div className="p-4 rounded border border-slate-800 bg-slate-900/30 flex items-center gap-3 text-slate-400">
            <CheckCircle size={16} className="text-green-500" />
            <span className="text-sm">ISO 27001 Format</span>
          </div>
          <div className="p-4 rounded border border-slate-800 bg-slate-900/30 flex items-center gap-3 text-slate-400">
            <CheckCircle size={16} className="text-green-500" />
            <span className="text-sm">Executive Summary</span>
          </div>
        </div>

        {/* Generated Reports List */}
        <div className="mt-12">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">
            Available Reports
          </h3>
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-4 p-4 rounded-lg border border-slate-800 bg-slate-900/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText size={18} className="text-cyber-cyan shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-mono text-slate-200 truncate">
                      {r.run_id}
                      {r.sample && (
                        <span className="ml-2 text-[10px] text-slate-500 border border-slate-700 rounded px-1.5 py-0.5 uppercase">
                          Sample
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      Generated {new Date(r.generatedAt).toLocaleString()} ·{" "}
                      {r.findings.length} findings
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setViewing(r)}
                  className="shrink-0 flex items-center gap-2 text-sm font-bold text-cyber-cyan hover:text-cyan-300 border border-slate-700 hover:border-cyber-cyan/50 rounded px-3 py-2 transition-colors"
                >
                  <Eye size={14} /> View
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {viewing && (
        <ReportViewer report={viewing} onClose={() => setViewing(null)} />
      )}
    </div>
  );
};

const ReportViewer: React.FC<{
  report: GeneratedReport;
  onClose: () => void;
}> = ({ report, onClose }) => {
  const total = report.findings.length;
  const high = report.findings.filter(
    (f) => f.severity === Severity.High
  ).length;
  const medium = report.findings.filter(
    (f) => f.severity === Severity.Medium
  ).length;
  const low = report.findings.filter((f) => f.severity === Severity.Low).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950">
          <div>
            <h3 className="text-lg font-bold text-white">
              Azure Security Report
            </h3>
            <p className="text-xs text-slate-500 font-mono">
              {report.run_id} · Generated{" "}
              {new Date(report.generatedAt).toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded"
              title="Print"
            >
              <Printer size={18} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
              Executive Summary
            </h4>
            <div className="grid grid-cols-4 gap-3">
              <div className="p-3 rounded border border-slate-800 bg-slate-950/50 text-center">
                <p className="text-2xl font-bold text-white">{total}</p>
                <p className="text-[10px] text-slate-500 uppercase">Total</p>
              </div>
              <div className="p-3 rounded border border-red-500/30 bg-red-500/5 text-center">
                <p className="text-2xl font-bold text-red-500">{high}</p>
                <p className="text-[10px] text-slate-500 uppercase">High</p>
              </div>
              <div className="p-3 rounded border border-orange-500/30 bg-orange-500/5 text-center">
                <p className="text-2xl font-bold text-orange-500">{medium}</p>
                <p className="text-[10px] text-slate-500 uppercase">Medium</p>
              </div>
              <div className="p-3 rounded border border-yellow-500/30 bg-yellow-500/5 text-center">
                <p className="text-2xl font-bold text-yellow-500">{low}</p>
                <p className="text-[10px] text-slate-500 uppercase">Low</p>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
              Findings Detail
            </h4>
            <div className="space-y-3">
              {report.findings.length > 0 ? (
                report.findings.map((f) => (
                  <div
                    key={f.id}
                    className="p-4 rounded border border-slate-800 bg-slate-950/40"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <span className="font-mono text-xs text-cyber-cyan">
                        {f.rule_id}
                      </span>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded uppercase"
                        style={{
                          color: SEVERITY_COLOR[f.severity],
                          backgroundColor: `${SEVERITY_COLOR[f.severity]}1a`,
                        }}
                      >
                        {f.severity}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 font-medium mb-1">
                      {f.description}
                    </p>
                    <p className="text-xs text-slate-500 font-mono mb-2">
                      {f.resource_id}
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      <span className="text-slate-500 font-bold">
                        Remediation:{" "}
                      </span>
                      {f.remediation_steps}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500 text-center py-6">
                  No findings recorded for this run.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Reports;
