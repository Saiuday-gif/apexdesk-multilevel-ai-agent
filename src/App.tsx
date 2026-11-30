import React, { useState, useEffect } from "react";

interface ChatMessage {
  id: string;
  sender: "user" | "agent";
  text: string;
  timestamp: string;
  channel: string;
}

const N8N_APEXDESK_WEBHOOK_URL = "/api/agent";
const RAZORPAY_MONTHLY_LINK = "https://rzp.io/rzp/QDWrlSDb";
const RAZORPAY_ONETIME_LINK = "https://rzp.io/rzp/lyzkgVe";

export default function App() {
  const [email, setEmail] = useState<string>("");
  const [activeEmail, setActiveEmail] = useState<string>("");
  const [daysLeft, setDaysLeft] = useState<number>(0);
  const [isTrialActive, setIsTrialActive] = useState<boolean>(false);
  const [expiryDateStr, setExpiryDateStr] = useState<string>("");

  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);

  const [selectedChannel, setSelectedChannel] = useState<string>("WhatsApp");
  const [clientName, setClientName] = useState<string>("");
  const [clientPhone, setClientPhone] = useState<string>("");
  const [inputMessage, setInputMessage] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      sender: "agent",
      text: "Hello! Welcome to ApexDesk Multi-Level AI Agent. Ask me to place or track orders, book or reschedule appointments, view your history, or escalate urgent support.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      channel: "System",
    },
  ]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const evaluateTrialStatus = (userEmail: string) => {
    const cleanEmail = userEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    const storageKey = `apexdesk_trial_${cleanEmail}`;
    let startTimestamp = localStorage.getItem(storageKey);

    if (!startTimestamp) {
      startTimestamp = Date.now().toString();
      localStorage.setItem(storageKey, startTimestamp);
    }

    const startDate = new Date(parseInt(startTimestamp, 10));
    const expiryDate = new Date(startDate.getTime() + 7 * 24 * 60 * 60 * 1000);
    const now = new Date();
    const diffMs = expiryDate.getTime() - now.getTime();
    const remainingDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    setActiveEmail(cleanEmail);
    setExpiryDateStr(
      expiryDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    );

    if (remainingDays > 0) {
      setDaysLeft(remainingDays);
      setIsTrialActive(true);
    } else {
      setDaysLeft(0);
      setIsTrialActive(false);
    }
  };

  useEffect(() => {
    const savedLastUser = localStorage.getItem("apexdesk_last_email");
    const savedTerms = localStorage.getItem("apexdesk_terms_accepted");
    if (savedTerms === "true") {
      setTermsAccepted(true);
    }
    if (savedLastUser) {
      setEmail(savedLastUser);
      evaluateTrialStatus(savedLastUser);
    }
  }, []);

  const handleTermsChange = (checked: boolean) => {
    setTermsAccepted(checked);
    localStorage.setItem("apexdesk_terms_accepted", checked ? "true" : "false");
  };

  const handleActivateTrial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !termsAccepted) return;
    localStorage.setItem("apexdesk_last_email", email.trim().toLowerCase());
    evaluateTrialStatus(email);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || !isTrialActive || loading) return;

    const userText = inputMessage.trim();
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const newUserMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: userText,
      timestamp: nowTime,
      channel: selectedChannel,
    };

    setMessages((prev) => [...prev, newUserMsg]);
    setInputMessage("");
    setLoading(true);
    setError("");

    try {
      const response = await fetch(N8N_APEXDESK_WEBHOOK_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({
          message: userText,
          chatInput: userText,
          channel: selectedChannel,
          name: clientName || "Website Lead",
          phone: clientPhone || "N/A",
          email: activeEmail,
          client_name: clientName || "Website Lead",
          client_phone: clientPhone || "N/A",
          client_email: activeEmail,
          sessionId: activeEmail,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Agent Error (${response.status}): ${errText}`);
      }

      const data = await response.json();
      const record = Array.isArray(data) ? data[0] : data;
      const replyText =
        record?.reply ||
        record?.output ||
        record?.message ||
        record?.text ||
        "Hello! I am ApexDesk AI Agent. How can I assist you today?";

      const newAgentMsg: ChatMessage = {
        id: `agent-${Date.now()}`,
        sender: "agent",
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        channel: selectedChannel,
      };

      setMessages((prev) => [...prev, newAgentMsg]);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to reach ApexDesk AI Agent";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const triggerQuickPrompt = (promptText: string) => {
    setInputMessage(promptText);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row font-sans">
      <aside className="w-full lg:w-80 bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-800 p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-6">
            <span className="text-2xl">⚡</span>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-white">
                ApexDesk AI
              </h2>
              <p className="text-xs text-indigo-400 font-medium">
                Multi-Level Business Agent
              </p>
            </div>
          </div>

          <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 mb-6">
            <h3 className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-3">
              7-Day Free Trial Access
            </h3>

            <form onSubmit={handleActivateTrial} className="space-y-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@business.com"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-indigo-500"
              />

              <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => handleTermsChange(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer"
                />
                <span>
                  I agree to the{" "}
                  <button
                    type="button"
                    onClick={() => setShowTermsModal(true)}
                    className="text-indigo-400 underline hover:text-indigo-300"
                  >
                    Terms & Conditions, Privacy & Refund Policy
                  </button>
                </span>
              </label>

              <button
                type="submit"
                disabled={!termsAccepted}
                className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-sm font-semibold text-white transition"
              >
                {activeEmail ? "Switch / Check Trial" : "Start 7-Day Free Trial"}
              </button>
            </form>

            {activeEmail && (
              <div className="mt-4 pt-3 border-t border-slate-700">
                {isTrialActive ? (
                  <div className="bg-emerald-950/60 border border-emerald-700/60 rounded-lg p-3">
                    <p className="text-xs text-emerald-300 font-semibold">
                      ACTIVE: {daysLeft} {daysLeft === 1 ? "Day" : "Days"} Left
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Valid until {expiryDateStr}
                    </p>
                  </div>
                ) : (
                  <div className="bg-rose-950/60 border border-rose-700/60 rounded-lg p-3">
                    <p className="text-xs text-rose-300 font-semibold">
                      TRIAL EXPIRED
                    </p>
                    <p className="text-[11px] text-slate-300 mt-1">
                      Upgrade below to keep your AI agent live 24/7.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 mb-6 space-y-2">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Included Integrations
            </h3>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>WhatsApp & Telegram Bot</span>
              <span className="text-emerald-400 font-semibold">Active</span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Neon PostgreSQL Primary DB</span>
              <span className="text-emerald-400 font-semibold">Active</span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Google Sheets Orders & CRM</span>
              <span className="text-emerald-400 font-semibold">Active</span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>9:00 AM Daily Reports</span>
              <span className="text-emerald-400 font-semibold">Active</span>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Commercial Plans
            </h3>
            <a
              href={termsAccepted ? RAZORPAY_MONTHLY_LINK : undefined}
              onClick={(e) => {
                if (!termsAccepted) {
                  e.preventDefault();
                  setShowTermsModal(true);
                }
              }}
              target="_blank"
              rel="noopener noreferrer"
              className={`block w-full text-center py-2.5 px-4 rounded-lg text-sm font-semibold text-white transition ${
                termsAccepted
                  ? "bg-emerald-600 hover:bg-emerald-500"
                  : "bg-slate-700 cursor-pointer opacity-75"
              }`}
            >
              Monthly Plan — ₹999/mo
            </a>
            <a
              href={termsAccepted ? RAZORPAY_ONETIME_LINK : undefined}
              onClick={(e) => {
                if (!termsAccepted) {
                  e.preventDefault();
                  setShowTermsModal(true);
                }
              }}
              target="_blank"
              rel="noopener noreferrer"
              className={`block w-full text-center py-2.5 px-4 rounded-lg border text-sm font-semibold text-white transition ${
                termsAccepted
                  ? "bg-slate-800 hover:bg-slate-700 border-slate-600"
                  : "bg-slate-800/60 border-slate-700 cursor-pointer opacity-75"
              }`}
            >
              Full App License — ₹20,000
            </a>
          </div>
        </div>

        <div className="mt-8 space-y-1">
          <button
            type="button"
            onClick={() => setShowTermsModal(true)}
            className="text-xs text-indigo-400 hover:text-indigo-300 underline block"
          >
            Terms, Privacy & Refund Policy
          </button>
          <p className="text-xs text-slate-500">
            ApexDesk AI • Multi-Channel Automation
          </p>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-10 max-w-6xl mx-auto w-full">
        <header className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-white">
              ApexDesk Multi-Level AI Agent
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              24/7 Autonomous Receptionist, Order Processor, Lead Manager & Calendar Scheduler
            </p>
          </div>
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full text-xs text-emerald-400 font-medium w-fit">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Multi-Level Workflow Ready
          </div>
        </header>

        {!activeEmail ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
            <h2 className="text-lg font-semibold text-white">
              Activate Your 7-Day Free Trial
            </h2>
            <p className="text-slate-400 text-sm max-w-lg mx-auto">
              Enter your business email in the left sidebar and accept the Terms & Conditions to test live order logging, WhatsApp notifications, appointment scheduling, and lead capture.
            </p>
          </div>
        ) : !isTrialActive ? (
          <div className="bg-rose-950/30 border border-rose-800 rounded-2xl p-8 text-center space-y-4">
            <h2 className="text-xl font-bold text-rose-300">
              Your 7-Day Free Trial Has Ended
            </h2>
            <p className="text-slate-300 text-sm max-w-md mx-auto">
              Continue automating your orders, client leads, calendar appointments, and multi-channel messages with ₹999/month or ₹20,000 full ownership.
            </p>
            <div className="flex flex-wrap justify-center gap-4 pt-2">
              <a
                href={termsAccepted ? RAZORPAY_MONTHLY_LINK : undefined}
                onClick={(e) => {
                  if (!termsAccepted) {
                    e.preventDefault();
                    setShowTermsModal(true);
                  }
                }}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-6 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white"
              >
                Subscribe — ₹999/month
              </a>
              <a
                href={termsAccepted ? RAZORPAY_ONETIME_LINK : undefined}
                onClick={(e) => {
                  if (!termsAccepted) {
                    e.preventDefault();
                    setShowTermsModal(true);
                  }
                }}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-6 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white"
              >
                Buy Full License — ₹20,
