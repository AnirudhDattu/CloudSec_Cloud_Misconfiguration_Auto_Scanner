// components/Profile.tsx

import React, { useEffect, useState } from "react";
import { getRuns, getFindings } from "../services/api";
import { Run, Finding } from "../types";
import {
  User,
  Mail,
  ShieldCheck,
  Calendar,
  Activity,
  KeyRound,
} from "lucide-react";

const Profile: React.FC = () => {
  const [runs, setRuns] = useState<Run[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);

  useEffect(() => {
    getRuns().then(setRuns);
    getFindings().then(setFindings);
  }, []);

  return (
    <div className="p-6 md:p-12 h-full overflow-y-auto animate-fade-in">
      <header className="mb-10">
        <h2 className="text-3xl font-bold text-white flex items-center gap-3">
          <User className="text-cyber-cyan" size={32} />
          ACCOUNT PROFILE
        </h2>
        <p className="text-slate-400 font-mono text-sm mt-1">
          IDENTITY AND ACTIVITY OVERVIEW
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Identity Card */}
        <div className="glass-panel p-8 rounded-xl border border-slate-700 lg:col-span-1">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-20 h-20 rounded-full bg-slate-800 border border-slate-600 flex items-center justify-center mb-4">
              <User size={32} className="text-cyber-cyan" />
            </div>
            <h3 className="text-xl font-bold text-white">Admin User</h3>
            <p className="text-xs text-slate-500 font-mono tracking-widest mt-1">
              SEC_OPS_LEAD
            </p>
          </div>

          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-3 text-slate-400">
              <Mail size={14} className="text-slate-600 shrink-0" />
              admin@cloudsec.ai
            </div>
            <div className="flex items-center gap-3 text-slate-400">
              <KeyRound size={14} className="text-slate-600 shrink-0" />
              Role: Security Operations Lead
            </div>
            <div className="flex items-center gap-3 text-slate-400">
              <Calendar size={14} className="text-slate-600 shrink-0" />
              Member since Jan 2023
            </div>
            <div className="flex items-center gap-3 text-slate-400">
              <ShieldCheck size={14} className="text-slate-600 shrink-0" />
              MFA: Enabled
            </div>
          </div>
        </div>

        {/* Activity Card */}
        <div className="glass-panel p-8 rounded-xl border border-slate-700 lg:col-span-2">
          <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
            <Activity size={16} className="text-cyan-400" />
            Account Activity
          </h3>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
            <div className="p-4 rounded-lg border border-slate-800 bg-slate-900/50">
              <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">
                Scans Run
              </p>
              <p className="text-2xl font-bold text-white">{runs.length}</p>
            </div>
            <div className="p-4 rounded-lg border border-slate-800 bg-slate-900/50">
              <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">
                Findings Reviewed
              </p>
              <p className="text-2xl font-bold text-white">
                {findings.length}
              </p>
            </div>
            <div className="p-4 rounded-lg border border-slate-800 bg-slate-900/50">
              <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">
                Last Login
              </p>
              <p className="text-2xl font-bold text-white">Today</p>
            </div>
          </div>

          <div className="text-sm text-slate-400 bg-slate-900/50 p-4 rounded border border-slate-800 leading-relaxed">
            This is a single-operator demo build — account switching, team
            invites, and permission management aren't wired up yet. Data
            source (mock vs. live backend) is controlled from{" "}
            <span className="text-cyber-cyan">Configuration</span>.
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
