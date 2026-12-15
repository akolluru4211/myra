"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { 

  getStrategicInitiatives, 
  saveStrategicInitiative,
  getFinancialRecords,
  getInvestorUpdates,
  saveInvestorUpdate,
  getTeamDirectory
} from "@/lib/db-service";
import { runFounderInsightAgent, AgentInsight } from "@/lib/ai-agents";
import { logInternalAction } from "@/lib/services/internal-audit-service";
import { 

  StrategicInitiative, 
  FinancialRecord, 
  InvestorUpdate, 
  TeamMember 
} from "@/lib/types";
import { 
  Briefcase, 
  TrendingUp, 
  Users, 
  DollarSign, 
  ShieldCheck, 
  Compass, 
  Sparkles, 
  FileText, 
  CheckCircle2, 
  Clock, 
  ArrowUpRight, 
  Activity, 
  Plus,
  RefreshCw,
  FolderLock,
  Building2,
  PieChart,
  Landmark,
  Target
} from "lucide-react";

type FounderTab = "radar" | "initiatives" | "financials" | "investors" | "ai_briefing";

export default function FounderWorkspacePage() {
  const { user, profile, role, loading: authLoading } = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<FounderTab>("radar");
  const [kpi, setKpi] = useState<{accounts:number;entrants:number;pending:number;confirmed:number;fees:number} | null>(null);
  const [initiatives, setInitiatives] = useState<StrategicInitiative[]>([]);
  const [financials, setFinancials] = useState<FinancialRecord[]>([]);
  const [investorUpdates, setInvestorUpdates] = useState<InvestorUpdate[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [aiInsights, setAiInsights] = useState<AgentInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);

  // Modals / forms
  const [showInitModal, setShowInitModal] = useState(false);
  const [newInitTitle, setNewInitTitle] = useState("");
  const [newInitOwner, setNewInitOwner] = useState("");
  const [newInitDeadline, setNewInitDeadline] = useState("");
  const [newInitBudget, setNewInitBudget] = useState(0);
  const [newInitOutcome, setNewInitOutcome] = useState("");

  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [newUpdateTitle, setNewUpdateTitle] = useState("");
  const [newUpdateQuarter, setNewUpdateQuarter] = useState("Q"+(1+Math.floor(new Date().getMonth()/3))+" "+new Date().getFullYear());
  const [newUpdateSummary, setNewUpdateSummary] = useState("");

  const isAuthorized = 
    role === "FOUNDER" || 
    role === "EXECUTIVE" || 
    role === "SUPER_ADMIN" || 
    role === "ADMIN" ||
    user?.role === "FOUNDER" ||
    user?.role === "EXECUTIVE";

  const effectiveRole = (role === "FOUNDER" || role === "ADMIN" || role === "SUPER_ADMIN") ? role : "FOUNDER";

  useEffect(() => {
    if (!authLoading && !isAuthorized) {
      router.replace("/login");
    }
  }, [authLoading, isAuthorized, router]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [kpiData, inits, finData, updates, teamData] = await Promise.all([
        fetch("/api/founder/financials", {cache:"no-store"})
          .then(async res => res.ok ? (await res.json()).financials : null).catch(()=>null),
        getStrategicInitiatives(),
        getFinancialRecords(),
        getInvestorUpdates(),
        getTeamDirectory()
      ]);
      setKpi(kpiData);
      setInitiatives(inits);
      setFinancials(finData);
      setInvestorUpdates(updates);
      setTeam(teamData);
    } catch (err) {
      console.error("Failed to load founder workspace:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      loadData();
    }
  }, [isAuthorized]);

  const handleRunAiBriefing = async () => {
    setAiLoading(true);
    try {
      const insights = await runFounderInsightAgent(role || "FOUNDER");
      setAiInsights(insights);
      if (user) {
        await logInternalAction({
          actorUserId: user.uid,
          actorRole: effectiveRole,
          action: "AI_FOUNDER_BRIEFING_RUN",
          resourceType: "executive_briefing",
          metadata: { count: insights.length }
        });
      }
    } catch (err) {
      console.error("Failed to run founder AI:", err);
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreateInitiative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInitTitle.trim() || !user) return;
    try {
      const created = await saveStrategicInitiative({
        title: newInitTitle.trim(),
        owner: newInitOwner.trim() || user.name || "Executive Office",
        priority: "HIGH",
        deadline: newInitDeadline,
        status: "ACTIVE",
        budget: Number(newInitBudget) || 0,
        expectedOutcome: newInitOutcome.trim(),
        progressPercentage: 10
      });
      setInitiatives(prev => [created, ...prev]);
      setShowInitModal(false);
      setNewInitTitle("");
      setNewInitOwner("");
      setNewInitOutcome("");
      await logInternalAction({
        actorUserId: user.uid,
        actorRole: effectiveRole,
        action: "STRATEGIC_INITIATIVE_CREATE",
        resourceType: "strategic_initiative",
        resourceId: created.id,
        metadata: { title: created.title, budget: created.budget }
      });
    } catch (err) {
      console.error("Error creating initiative:", err);
    }
  };

  const handleCreateInvestorUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUpdateTitle.trim() || !newUpdateSummary.trim() || !user) return;
    try {
      const created = await saveInvestorUpdate({
        title: newUpdateTitle.trim(),
        quarter: newUpdateQuarter,
        highlights: [newUpdateSummary.trim()],
        kpis: {revenue:"Unavailable", growth:"Unavailable", burnRate:"Unavailable", runway:"Unavailable"},
        productProgress:newUpdateSummary.trim(),
        partnerships:"", teamUpdates:"", challenges:"", nextQuarterGoals:[],
        status:"DRAFT"
      });
      setInvestorUpdates(prev => [created, ...prev]);
      setShowUpdateModal(false);
      setNewUpdateTitle("");
      setNewUpdateSummary("");
      await logInternalAction({
        actorUserId: user.uid,
        actorRole: effectiveRole,
        action: "INVESTOR_UPDATE_CREATE",
        resourceType: "investor_update",
        resourceId: created.id,
        metadata: { title: created.title, quarter: created.quarter }
      });
    } catch (err) {
      console.error("Error creating investor update:", err);
    }
  };

  if (authLoading || (!isAuthorized && typeof window !== "undefined")) {
    return (
      <div className="min-h-screen bg-[#FCFCFB] flex items-center justify-center text-[#5E6573]">
        <div className="flex items-center gap-3 p-6 border-[#EBECEF] border-b">
          <RefreshCw className="w-5 h-5 animate-spin text-amber-600" />
          <span className="text-sm font-semibold text-[#13141B]">Verifying Executive Authentication &amp; Access...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FCFCFB] text-[#13141B] p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1536px] mx-auto font-sans selection:bg-[#00D2B4]/20 selection:text-[#0A5245]">

      {/* Top Banner Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 p-6 sm:p-8 border-[#EBECEF] border-b">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-[#13141B] text-white flex items-center gap-1.5 font-mono">
              <Briefcase className="w-3.5 h-3.5 text-amber-400" />
              <span>EXECUTIVE &amp; FOUNDER SUITE</span>
            </span>
            <span className="text-xs text-[#5E6573] font-mono">
              Account and payment records
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#13141B] tracking-tight">
            Founder &amp; Executive Command Center
          </h1>
          <p className="text-xs sm:text-sm text-[#5E6573]">
            Platform totals come from the database. Initiatives, statements and investor drafts are stored on this device.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          <button 
            onClick={handleRunAiBriefing}
            disabled={aiLoading}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiLoading ? "Analyzing..." : "Claude Executive Briefing"}</span>
          </button>
          <button
            onClick={loadData}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-[#F4F6FB] hover:bg-[#EBECEF] border border-[#E8ECF2] text-xs font-bold text-[#13141B] transition-colors flex items-center gap-2 cursor-pointer shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#5E6573] ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {!loading && !kpi && <p role="alert">Couldn’t load platform totals. Refresh to try again.</p>}
      {kpi && <dl className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {[
          ["Registered accounts", kpi.accounts],
          ["EdThon registrations", kpi.entrants],
          ["Confirmed plan payments", "₹" + kpi.confirmed.toLocaleString("en-IN")],
          ["Captured entry fees", "₹" + kpi.fees.toLocaleString("en-IN")],
        ].map(([label,value]) => <div key={label} className="border-b border-amber-900 py-4">
          <dt className="text-sm">{label}</dt><dd className="mt-2 text-2xl font-semibold">{value}</dd>
        </div>)}
      </dl>}

      {/* Main Tab Navigation */}
      <div className="flex border-b border-[#EBECEF] gap-2 overflow-x-auto pb-px">
        {[
          { id: "radar", label: "Executive Radar & Runway", icon: Activity },
          { id: "initiatives", label: "Strategic Initiatives & Board Roadmap", icon: Compass, count: initiatives.length },
          { id: "financials", label: "Financial Statements & P&L", icon: DollarSign, count: financials.length },
          { id: "investors", label: "Investor Relations & Updates", icon: Landmark, count: investorUpdates.length },
          { id: "ai_briefing", label: "AI Executive Briefing", icon: Sparkles },
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as FounderTab)}
              className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer rounded-t-xl ${
                active 
                  ? "border-[#13141B] text-[#13141B] bg-white shadow-xs" 
                  : "border-transparent text-[#5E6573] hover:text-[#13141B] hover:bg-white/50"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                  active ? "bg-[#13141B] text-white" : "bg-[#F4F6FB] text-[#5E6573]"
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      <main>
        {loading ? (
          <div className="py-24 text-center text-[#5E6573] border-[#EBECEF] border-b">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-amber-600" />
            <p className="text-sm font-bold text-[#13141B]">Loading executive telemetry...</p>
          </div>
        ) : (
          <>
            {/* TAB 1: EXECUTIVE RADAR */}
            {activeTab === "radar" && kpi && (
              <section className="space-y-3">
                <h2 className="text-lg font-semibold">Payments awaiting bank confirmation · {kpi.pending}</h2>
                <p>Totals exclude refunded entries and show gross amounts before fees. Entry fees are counted at capture. Plan payments are counted after settlement confirmation.</p>
                <a href="/admin/billing-settlements" className="inline-block underline">Review settlements</a>
              </section>
            )}

            {/* TAB 2: STRATEGIC INITIATIVES */}
            {activeTab === "initiatives" && (
              <div className="space-y-6">
                <div className="p-6 sm:p-8 border-[#EBECEF] space-y-5 border-b">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-[#13141B]">Board-Level Strategic Initiatives</h2>
                      <p className="text-xs text-[#5E6573]">High-impact quarterly strategic deliverables and capital allocation</p>
                    </div>
                    <button
                      onClick={() => setShowInitModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#13141B] hover:bg-[#252632] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Strategic Initiative
                    </button>
                  </div>

                  {initiatives.length === 0 ? (
                    <div className="p-12 text-center border border-dashed border-[#EBECEF] rounded-2xl bg-[#FCFCFB] text-[#5E6573]">
                      <Compass className="w-8 h-8 mx-auto mb-2 text-[#8E95A5]" />
                      <p className="text-sm font-bold text-[#13141B]">No strategic initiatives active</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {initiatives.map((init) => (
                        <div
                          key={init.id}
                          className="p-5 rounded-2xl bg-[#FCFCFB] border border-[#EBECEF] hover:border-slate-300 transition-all space-y-3 shadow-2xs"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-bold text-[#13141B]">{init.title}</h3>
                              <p className="text-xs text-[#5E6573] mt-0.5">
                                Owner: <strong className="text-[#13141B]">{init.owner}</strong> &bull; Deadline: {init.deadline}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                                Budget: ₹{(init.budget / 100000).toFixed(1)}L
                              </span>
                              <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase ${
                                init.priority === "CRITICAL" ? "bg-rose-50 text-rose-700 border border-rose-200" :
                                init.priority === "HIGH" ? "bg-amber-50 text-amber-700 border border-amber-200" :
                                "bg-[#F4F6FB] text-[#5E6573] border border-[#E8ECF2]"
                              }`}>
                                {init.priority}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs text-[#5E6573]">
                              <span>Expected: {init.expectedOutcome}</span>
                              <span className="font-bold font-mono text-[#13141B]">{init.progressPercentage}%</span>
                            </div>
                            <div className="w-full bg-[#EBECEF] rounded-full h-2 overflow-hidden">
                              <div
                                className="bg-amber-600 h-2 rounded-full transition-all duration-300"
                                style={{ width: `${init.progressPercentage}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: FINANCIALS */}
            {activeTab === "financials" && (
              <div className="space-y-6">
                <div className="p-6 sm:p-8 border-[#EBECEF] space-y-5 border-b">
                  <div>
                    <h2 className="text-base font-bold text-[#13141B]">Monthly Financial Statement &amp; P&amp;L</h2>
                    <p className="text-xs text-[#5E6573]">Locally recorded revenue, expenses and cash flow</p>
                  </div>

                  {financials.length === 0 ? (
                    <div className="p-12 text-center border border-dashed border-[#EBECEF] rounded-2xl bg-[#FCFCFB] text-[#5E6573]">
                      <DollarSign className="w-8 h-8 mx-auto mb-2 text-[#8E95A5]" />
                      <p className="text-sm font-bold text-[#13141B]">No financial statements logged</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-[#EBECEF]">
                      <table className="w-full text-xs text-left text-[#13141B]">
                        <thead className="bg-[#F4F6FB] text-[#5E6573] uppercase text-[10px] border-b border-[#EBECEF] font-bold">
                          <tr>
                            <th className="py-3 px-4">Period</th>
                            <th className="py-3 px-4">Revenue</th>
                            <th className="py-3 px-4">Expenses</th>
                            <th className="py-3 px-4">Net Cash Flow</th>
                            <th className="py-3 px-4">Closing Cash</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EBECEF] bg-white">
                          {financials.map((fin) => (
                            <tr key={fin.id} className="hover:bg-[#FCFCFB]">
                              <td className="py-3 px-4 font-bold text-[#13141B]">{fin.month}</td>
                              <td className="py-3 px-4 text-emerald-700 font-bold font-mono">₹{fin.revenue.toLocaleString("en-IN")}</td>
                              <td className="py-3 px-4 text-rose-700 font-bold font-mono">₹{fin.expenses.toLocaleString("en-IN")}</td>
                              <td className={`py-3 px-4 font-bold font-mono ${fin.netCashFlow >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                                ₹{fin.netCashFlow.toLocaleString("en-IN")}
                              </td>
                              <td className="py-3 px-4 text-[#5E6573] font-mono font-semibold">₹{fin.closingCash.toLocaleString("en-IN")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: INVESTOR RELATIONS */}
            {activeTab === "investors" && (
              <div className="space-y-6">
                <div className="p-6 sm:p-8 border-[#EBECEF] space-y-5 border-b">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-[#13141B]">Quarterly Investor Memoranda &amp; Updates</h2>
                      <p className="text-xs text-[#5E6573]">Cap table, quarterly shareholder letters, and growth milestones</p>
                    </div>
                    <button
                      onClick={() => setShowUpdateModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#13141B] hover:bg-[#252632] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Compose Investor Memo
                    </button>
                  </div>

                  {investorUpdates.length === 0 ? (
                    <div className="p-12 text-center border border-dashed border-[#EBECEF] rounded-2xl bg-[#FCFCFB] text-[#5E6573]">
                      <FileText className="w-8 h-8 mx-auto mb-2 text-[#8E95A5]" />
                      <p className="text-sm font-bold text-[#13141B]">No investor memoranda created</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {investorUpdates.map((update) => (
                        <div
                          key={update.id}
                          className="p-5 rounded-2xl bg-[#FCFCFB] border border-[#EBECEF] hover:border-slate-300 transition-all space-y-3 shadow-2xs"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-md bg-[#13141B] text-white font-mono text-[10px] font-bold">
                                {update.quarter}
                              </span>
                              <h3 className="text-sm font-bold text-[#13141B]">{update.title}</h3>
                            </div>
                            <span className="text-xs text-[#5E6573] font-mono">{new Date(update.createdAt).toLocaleDateString()}</span>
                          </div>

                          <p className="text-xs text-[#5E6573] leading-relaxed bg-white p-4 rounded-xl border border-[#EBECEF]">
                            {update.productProgress || (update.highlights && update.highlights.join(". ")) || "No summary provided."}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: AI BRIEFING */}
            {activeTab === "ai_briefing" && (
              <div className="space-y-6">
                <div className="p-6 sm:p-8 border-[#EBECEF] space-y-6 border-b">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-[#13141B] flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-amber-600" />
                        Claude AI Executive Briefing Copilot
                      </h2>
                      <p className="text-xs text-[#5E6573] mt-1">
                        Executive radar analysis, capital allocation advisory, and enterprise partnership health check.
                      </p>
                    </div>
                    <button
                      onClick={handleRunAiBriefing}
                      disabled={aiLoading}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50 self-start sm:self-auto cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? "animate-spin" : ""}`} />
                      <span>{aiLoading ? "Analyzing..." : "Generate Strategic Briefing"}</span>
                    </button>
                  </div>

                  {aiInsights.length === 0 ? (
                    <div className="text-center py-12 border border-dashed border-[#EBECEF] rounded-2xl bg-[#FCFCFB] text-[#5E6573]">
                      <Sparkles className="w-8 h-8 mx-auto mb-2 text-amber-500" />
                      <p className="text-sm font-bold text-[#13141B]">No executive briefings generated</p>
                      <p className="text-xs text-[#5E6573] mt-1 mb-4">Check saved initiatives for risks.</p>
                      <button
                        onClick={handleRunAiBriefing}
                        className="px-4 py-2 rounded-xl bg-[#13141B] hover:bg-[#252632] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                      >
                        Generate Briefing Now
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {aiInsights.map((insight, idx) => (
                        <div key={insight.id || idx} className="p-5 rounded-2xl bg-[#FCFCFB] border border-[#EBECEF] shadow-2xs">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2">
                              <span className={`text-[10px] px-2.5 py-0.5 rounded-md font-bold uppercase ${
                                insight.category === "BOTTLENECK" ? "bg-rose-50 text-rose-700 border border-rose-200" :
                                insight.category === "OPPORTUNITY" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" :
                                "bg-amber-50 text-amber-700 border border-amber-200"
                              }`}>
                                {insight.category}
                              </span>
                              <h3 className="text-sm font-bold text-[#13141B]">{insight.headline}</h3>
                            </div>
                            <span className="text-[10px] text-[#5E6573] font-mono">{insight.agentName}</span>
                          </div>
                          <p className="text-xs text-[#5E6573] mb-3">{insight.detail}</p>
                          {insight.actionableStep && (
                            <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                              <span><strong>Executive Action:</strong> {insight.actionableStep}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* MODAL: Strategic Initiative */}
      {showInitModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="border-[#EBECEF] max-w-md w-full p-6 sm:p-8 border-b">
            <h3 className="text-base font-extrabold text-[#13141B] mb-4">Create Strategic Initiative</h3>
            <form onSubmit={handleCreateInitiative} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Initiative Title</label>
                <input
                  type="text"
                  required
                  value={newInitTitle}
                  onChange={e => setNewInitTitle(e.target.value)}
                  placeholder="e.g. Expand Enterprise College Placements Tier-1"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] focus:outline-none focus:border-[#13141B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Owner / Lead</label>
                  <input
                    type="text"
                    value={newInitOwner}
                    onChange={e => setNewInitOwner(e.target.value)}
                    placeholder="Executive Lead"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] focus:outline-none focus:border-[#13141B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Target Deadline</label>
                  <input
                    type="date"
                    value={newInitDeadline}
                    onChange={e => setNewInitDeadline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] font-mono focus:outline-none focus:border-[#13141B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Budget Allocation (INR)</label>
                <input
                  type="number"
                  value={newInitBudget}
                  onChange={e => setNewInitBudget(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] font-mono focus:outline-none focus:border-[#13141B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Expected Strategic Outcome</label>
                <textarea
                  rows={2}
                  value={newInitOutcome}
                  onChange={e => setNewInitOutcome(e.target.value)}
                  placeholder="Target outcome and KPI impact..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] focus:outline-none focus:border-[#13141B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowInitModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F4F6FB] hover:bg-[#EBECEF] text-[#5E6573] text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#13141B] hover:bg-[#252632] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  Save Initiative
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Investor Update */}
      {showUpdateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="border-[#EBECEF] max-w-md w-full p-6 sm:p-8 border-b">
            <h3 className="text-base font-extrabold text-[#13141B] mb-4">Compose Investor Memo</h3>
            <form onSubmit={handleCreateInvestorUpdate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Memo Title</label>
                <input
                  type="text"
                  required
                  value={newUpdateTitle}
                  onChange={e => setNewUpdateTitle(e.target.value)}
                  placeholder="e.g. Q1 2026 Shareholder Memo & Growth Update"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] focus:outline-none focus:border-[#13141B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Quarter</label>
                <select
                  value={newUpdateQuarter}
                  onChange={e => setNewUpdateQuarter(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] font-semibold focus:outline-none focus:border-[#13141B]"
                >
                  {[1,2,3,4].map(q => <option key={q}>Q{q} {new Date().getFullYear()}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E6573] uppercase mb-1">Executive Summary &amp; Highlights</label>
                <textarea
                  required
                  rows={4}
                  value={newUpdateSummary}
                  onChange={e => setNewUpdateSummary(e.target.value)}
                  placeholder="Highlight key milestones, MRR growth, and roadmap execution..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6FB] border border-[#E8ECF2] text-xs text-[#13141B] focus:outline-none focus:border-[#13141B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F4F6FB] hover:bg-[#EBECEF] text-[#5E6573] text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#13141B] hover:bg-[#252632] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  Publish Memo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
