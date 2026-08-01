// components/Dashboard.tsx

import React, { useEffect, useState } from "react";
import { getFindings, getTrend, getRuns, triggerScan } from "../services/api";
import { Finding, TrendPoint, Severity, Run } from "../types";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle,
  Activity,
  Server,
  Play,
  Loader2,
  RefreshCw,
  Cloud,
  Layers,
} from "lucide-react";

const COLORS = {
  [Severity.High]: "#ef4444",
  [Severity.Medium]: "#f97316",
  [Severity.Low]: "#eab308",
  [Severity.Informational]: "#3b82f6",
};

const PIE_COLOR_BY_LABEL: Record<string, string> = {
  High: COLORS[Severity.High],
  Medium: COLORS[Severity.Medium],
  Low: COLORS[Severity.Low],
  Info: COLORS[Severity.Informational],
};

const Dashboard: React.FC = () => {
  const [findings, setFindings] = useState<Finding[]>([]);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const fetchData = async () => {
    const [fData, tData, rData] = await Promise.all([
      getFindings(),
      getTrend(),
      getRuns(),
    ]);
    setFindings(fData);
    setTrend(tData);
    setRuns(rData);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleScan = async () => {
    setScanning(true);
    try {
      await triggerScan();
      // Artificial delay for UX if the scan is instant (mock mode)
      setTimeout(async () => {
        await fetchData();
        setScanning(false);
      }, 1500);
    } catch (error) {
      console.error("Scan failed", error);
      setScanning(false);
    }
  };

  const trendFixed = trend.map((t) => ({
    ...t,
    date: new Date(`2024-${t.date.replace("/", "-")}`), // dummy year
  }));

  // Derived Stats
  const total = findings.length;
  const high = findings.filter((f) => f.severity === Severity.High).length;
  const medium = findings.filter((f) => f.severity === Severity.Medium).length;
  const low = findings.filter((f) => f.severity === Severity.Low).length;
  const info = findings.filter(
    (f) => f.severity === Severity.Informational
  ).length;

  const pieData = [
    { name: "High", value: high },
    { name: "Medium", value: medium },
    { name: "Low", value: low },
    { name: "Info", value: info },
  ].filter((d) => d.value > 0);

  // Findings grouped by service
  const serviceCounts: Record<string, number> = {};
  findings.forEach((f) => {
    serviceCounts[f.service] = (serviceCounts[f.service] || 0) + 1;
  });
  const serviceData = Object.entries(serviceCounts)
    .map(([service, count]) => ({ service, count }))
    .sort((a, b) => b.count - a.count);

  // Cloud account / resource inventory derived from resource_id (ARM-style IDs
  // carry subscription + resource group; plain resource names fall back to "Unscoped")
  const severityRank: Record<Severity, number> = {
    [Severity.High]: 3,
    [Severity.Medium]: 2,
    [Severity.Low]: 1,
    [Severity.Informational]: 0,
  };

  const armPattern =
    /\/subscriptions\/([^/]+)\/resourceGroups\/([^/]+)\//i;

  type AccountBucket = {
    key: string;
    subscription: string;
    resourceGroup: string;
    resources: Set<string>;
    findingCount: number;
    topSeverity: Severity;
  };
  const accountMap: Record<string, AccountBucket> = {};

  findings.forEach((f) => {
    const match = f.resource_id.match(armPattern);
    const subscription = match ? match[1] : "unscoped";
    const resourceGroup = match ? match[2] : "Standalone Resources";
    const key = `${subscription}/${resourceGroup}`;

    if (!accountMap[key]) {
      accountMap[key] = {
        key,
        subscription,
        resourceGroup,
        resources: new Set(),
        findingCount: 0,
        topSeverity: Severity.Informational,
      };
    }
    const bucket = accountMap[key];
    bucket.resources.add(f.resource_id);
    bucket.findingCount += 1;
    if (severityRank[f.severity] > severityRank[bucket.topSeverity]) {
      bucket.topSeverity = f.severity;
    }
  });

  const accountRows = Object.values(accountMap).sort(
    (a, b) => b.findingCount - a.findingCount
  );

  // Top individual affected resources
  type ResourceRow = {
    resource_id: string;
    service: string;
    count: number;
    topSeverity: Severity;
  };
  const resourceMap: Record<string, ResourceRow> = {};
  findings.forEach((f) => {
    if (!resourceMap[f.resource_id]) {
      resourceMap[f.resource_id] = {
        resource_id: f.resource_id,
        service: f.service,
        count: 0,
        topSeverity: Severity.Informational,
      };
    }
    const row = resourceMap[f.resource_id];
    row.count += 1;
    if (severityRank[f.severity] > severityRank[row.topSeverity]) {
      row.topSeverity = f.severity;
    }
  });
  const topResources = Object.values(resourceMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center text-slate-500 font-mono">
        <Loader2 className="animate-spin mr-2" /> LOADING DATA...
      </div>
    );
  }

  return (
    <div className="p-6 md:p-12 space-y-8 animate-fade-in">
      <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">
            Security Overview
          </h2>
          <p className="text-slate-400 font-mono text-sm">
            LAST RUN: {runs[runs.length - 1]?.run_id || "UNKNOWN"}
            <span className="mx-2 text-slate-600">|</span>
            STATUS: <span className="text-green-400">ACTIVE</span>
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={fetchData}
            className="p-3 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Refresh Data"
          >
            <RefreshCw size={20} />
          </button>
          <button
            onClick={handleScan}
            disabled={scanning}
            className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm tracking-wide transition-all shadow-lg shadow-blue-900/20 flex items-center gap-2 disabled:opacity-70 disabled:cursor-wait"
          >
            {scanning ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
            {scanning ? "SCANNING..." : "NEW SCAN"}
          </button>
        </div>
      </header>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <KpiCard
          title="TOTAL FINDINGS"
          value={total}
          icon={<Server size={24} />}
          color="text-white"
          borderColor="border-slate-700"
        />
        <KpiCard
          title="HIGH SEVERITY"
          value={high}
          icon={<AlertTriangle size={24} />}
          color="text-red-500"
          borderColor="border-red-500/30"
          bg="bg-red-500/5"
        />
        <KpiCard
          title="MEDIUM SEVERITY"
          value={medium}
          icon={<Activity size={24} />}
          color="text-orange-500"
          borderColor="border-orange-500/30"
          bg="bg-orange-500/5"
        />
        <KpiCard
          title="RUNS COMPLETED"
          value={runs.length}
          icon={<CheckCircle size={24} />}
          color="text-cyan-400"
          borderColor="border-cyan-500/30"
        />
      </div>

      {/* Charts Area */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Trend Chart */}
        <div className="glass-panel p-6 rounded-xl border border-slate-800 bg-slate-900/40">
          <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
            <Activity size={16} className="text-cyan-400" />
            Vulnerability Trend
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1e293b"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  stroke="#64748b"
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  dy={10}
                />
                <YAxis
                  stroke="#64748b"
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  dx={-10}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    color: "#fff",
                  }}
                  itemStyle={{ fontFamily: "sans-serif", fontSize: "12px" }}
                  cursor={{ stroke: "#334155", strokeWidth: 1 }}
                />
                <Legend wrapperStyle={{ paddingTop: "20px" }} />
                <Line
                  type="monotone"
                  dataKey="high"
                  stroke="#ef4444"
                  strokeWidth={3}
                  dot={false}
                  activeDot={{ r: 6, fill: "#ef4444" }}
                />
                <Line
                  type="monotone"
                  dataKey="medium"
                  stroke="#f97316"
                  strokeWidth={3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="low"
                  stroke="#eab308"
                  strokeWidth={3}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Severity Distribution */}
        <div className="glass-panel p-6 rounded-xl border border-slate-800 bg-slate-900/40">
          <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
            <AlertTriangle size={16} className="text-cyan-400" />
            Severity Distribution
          </h3>
          <div className="h-64 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={90}
                  paddingAngle={4}
                  dataKey="value"
                  stroke="none"
                >
                  {pieData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={PIE_COLOR_BY_LABEL[entry.name]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    color: "#fff",
                    borderRadius: "8px",
                  }}
                />
                <Legend verticalAlign="bottom" height={36} iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Findings by Service + Top Affected Resources */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="glass-panel p-6 rounded-xl border border-slate-800 bg-slate-900/40">
          <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
            <Layers size={16} className="text-cyan-400" />
            Findings by Service
          </h3>
          <div className="h-64 w-full">
            {serviceData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={serviceData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#1e293b"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    stroke="#64748b"
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="service"
                    stroke="#64748b"
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={120}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      color: "#fff",
                    }}
                    cursor={{ fill: "rgba(51,65,85,0.2)" }}
                  />
                  <Bar dataKey="count" fill="#22d3ee" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500 text-sm font-mono">
                NO SERVICE DATA
              </div>
            )}
          </div>
        </div>

        <div className="glass-panel p-6 rounded-xl border border-slate-800 bg-slate-900/40">
          <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
            <Server size={16} className="text-cyan-400" />
            Top Affected Resources
          </h3>
          <div className="space-y-3 max-h-64 overflow-y-auto custom-scrollbar pr-1">
            {topResources.length > 0 ? (
              topResources.map((r) => (
                <div
                  key={r.resource_id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-800 bg-slate-950/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-slate-200 truncate">
                      {r.resource_id}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {r.service}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded uppercase"
                      style={{
                        color: COLORS[r.topSeverity],
                        backgroundColor: `${COLORS[r.topSeverity]}1a`,
                      }}
                    >
                      {r.topSeverity}
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      x{r.count}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500 text-sm font-mono">
                NO RESOURCE DATA
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cloud Accounts Overview */}
      <div className="glass-panel p-6 rounded-xl border border-slate-800 bg-slate-900/40">
        <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
          <Cloud size={16} className="text-cyan-400" />
          Cloud Accounts Overview
        </h3>
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="p-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  Subscription
                </th>
                <th className="p-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  Resource Group
                </th>
                <th className="p-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  Resources
                </th>
                <th className="p-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  Findings
                </th>
                <th className="p-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  Top Severity
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {accountRows.length > 0 ? (
                accountRows.map((a) => (
                  <tr key={a.key} className="hover:bg-slate-800/30">
                    <td className="p-3 text-sm font-mono text-slate-300">
                      {a.subscription}
                    </td>
                    <td className="p-3 text-sm text-slate-300">
                      {a.resourceGroup}
                    </td>
                    <td className="p-3 text-sm text-slate-400">
                      {a.resources.size}
                    </td>
                    <td className="p-3 text-sm text-slate-400">
                      {a.findingCount}
                    </td>
                    <td className="p-3">
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded uppercase"
                        style={{
                          color: COLORS[a.topSeverity],
                          backgroundColor: `${COLORS[a.topSeverity]}1a`,
                        }}
                      >
                        {a.topSeverity}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    className="p-6 text-center text-slate-500 font-mono text-sm"
                  >
                    NO ACCOUNT DATA
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  title: string;
  value: number;
  icon: React.ReactNode;
  color: string;
  borderColor: string;
  bg?: string;
}> = ({ title, value, icon, color, borderColor, bg = "bg-slate-900/50" }) => (
  <div
    className={`relative overflow-hidden rounded-xl border ${borderColor} ${bg} p-6 transition-all hover:shadow-lg hover:shadow-black/20`}
  >
    <div className="flex justify-between items-start mb-4">
      <div>
        <p className="text-slate-400 text-[10px] font-bold tracking-widest uppercase mb-2">
          {title}
        </p>
        <h4 className={`text-4xl font-bold tracking-tight ${color}`}>
          {value}
        </h4>
      </div>
      <div className={`p-3 rounded-full bg-white/5 ${color}`}>{icon}</div>
    </div>
  </div>
);

export default Dashboard;
