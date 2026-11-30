import React, { useState, useEffect } from "react";

interface ChatMessage {
  id: string;
  sender: "user" | "agent";
  text: string;
  timestamp: string;
  channel: string;
  statusTag?: string;
}

const N8N_APEXDESK_WEBHOOK_URL = "/api/agent";
const RAZORPAY_MONTHLY_LINK = "https://rzp.io/rzp/QDWrlSDb";
const RAZORPAY_ONETIME_LINK = "https://rzp.io/rzp/lyzkgVe";
const ADMIN_EMAIL = "saiuday8161@gmail.com";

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
  const [meetingDate, setMeetingDate] = useState<string>("");
  const [meetingTime, setMeetingTime] = useState<string>("11:30");
  const [inputMessage, setInputMessage] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      sender: "agent",
      text: "Hello! Welcome to ApexDesk Multi-Level AI Agent. Ask me to place or track orders, schedule or reschedule Google Calendar meetings, view your history, or escalate urgent support.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      channel: "System",
    },
  ]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const evaluateTrialStatus = (userEmail: string) => {
    const cleanEmail = userEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    if (cleanEmail === ADMIN_EMAIL) {
      setActiveEmail(cleanEmail);
      setDaysLeft(999);
      setIsTrialActive(true);
      setExpiryDateStr("Lifetime Unlimited (Admin)");
      return;
    }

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

  const handleExportTranscript = () => {
    const content = messages
      .map((m) => `[${m.timestamp}] (${m.channel}) ${m.sender.toUpperCase()}: ${m.text}`)
      .join("\n\n");
    const blob = new Blob([`ApexDesk AI Session Transcript (${activeEmail})\n\n${content}`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `apexdesk-transcript-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleQuickCalendarBook = () => {
    const chosenDate = meetingDate || "tomorrow";
    const chosenTime = meetingTime || "11:30";
    const leadLabel = clientName.trim() ? ` for ${clientName.trim()}` : "";
    const phoneLabel = clientPhone.trim() ? ` (phone: ${clientPhone.trim()})` : "";
    setInputMessage(
      `Schedule a client demo meeting on ${chosenDate} at ${chosenTime} IST${leadLabel}${phoneLabel}, save it in Google Calendar and Lead CRM sheet, and send confirmation.`
    );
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
        statusTag:
          record?.status && record.status !== "success" && record.status !== "greeting"
            ? String(record.status)
            : undefined,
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
              {activeEmail === ADMIN_EMAIL ? "Admin Master Access" : "7-Day Free Trial Access"}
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
                {activeEmail ? "Switch / Check Access" : "Start 7-Day Free Trial"}
              </button>
            </form>

            {activeEmail && (
              <div className="mt-4 pt-3 border-t border-slate-700">
                {activeEmail === ADMIN_EMAIL ? (
                  <div className="bg-indigo-950/70 border border-indigo-500/70 rounded-lg p-3">
                    <p className="text-xs text-indigo-300 font-bold">
                      ADMIN UNLIMITED ACCESS
                    </p>
                    <p className="text-[11px] text-emerald-300 mt-1">
                      {expiryDateStr}
                    </p>
                  </div>
                ) : isTrialActive ? (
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
              <span>Google Calendar Auto-Sync</span>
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
              Enter your business email in the left sidebar and accept the Terms & Conditions to test live order logging, WhatsApp notifications, Google Calendar scheduling, and lead capture.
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
                Buy Full License — ₹20,000
              </a>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 h-fit">
              <h2 className="text-base font-semibold text-white">
                Channel & Client Context
              </h2>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Active Channel Simulation
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {["WhatsApp", "Telegram", "Web Chat"].map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setSelectedChannel(ch)}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition ${
                        selectedChannel === ch
                          ? "bg-indigo-600 border-indigo-500 text-white"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Client / Customer Name
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Karthik Sharma"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Client WhatsApp Phone (for Instant Alert)
                </label>
                <input
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="e.g. 918555892883"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-400">
                    📅 Google Calendar Slot
                  </span>
                  <span className="text-[10px] text-emerald-400">Auto-Sync</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="time"
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleQuickCalendarBook}
                  className="w-full py-1.5 px-3 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-xs font-semibold text-white transition"
                >
                  Prepare Calendar Booking Prompt
                </button>
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-2">
                <p className="text-xs font-semibold text-slate-400">
                  Quick Test Actions
                </p>
                <button
                  type="button"
                  onClick={() =>
                    triggerQuickPrompt("Place a new order for 2 Enterprise AI Packages and send WhatsApp confirmation.")
                  }
                  className="w-full text-left text-xs p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
                >
                  📦 Place New Order + WhatsApp Alert
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerQuickPrompt("Check the status of my latest order from the database.")
                  }
                  className="w-full text-left text-xs p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
                >
                  🔍 Live Track Latest Order Status
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerQuickPrompt("Book an appointment for tomorrow at 11:30 AM IST in Google Calendar and send confirmation.")
                  }
                  className="w-full text-left text-xs p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
                >
                  📅 Book Calendar Appointment + WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerQuickPrompt("Reschedule my scheduled meeting to tomorrow at 4:00 PM IST.")
                  }
                  className="w-full text-left text-xs p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
                >
                  🔄 Reschedule / Cancel Meeting
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerQuickPrompt("Show my recent orders and appointment history.")
                  }
                  className="w-full text-left text-xs p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
                >
                  📜 View My Order & Booking History
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerQuickPrompt("Urgent priority support needed for custom SaaS onboarding.")
                  }
                  className="w-full text-left text-xs p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-rose-300 transition"
                >
                  🚨 Escalate Priority Human Support
                </button>
              </div>
            </section>

            <section className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col h-[680px]">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 gap-2">
                <h2 className="text-base font-semibold text-white">
                  Live Multi-Level Agent Console ({selectedChannel})
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportTranscript}
                    className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                  >
                    ⬇ Export Chat
                  </button>
                  <span className="text-xs text-slate-400 hidden sm:inline">
                    {activeEmail}
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-3 pr-1">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col max-w-[82%] ${
                      msg.sender === "user" ? "ml-auto items-end" : "mr-auto items-start"
                    }`}
                  >
                    <div
                      className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                        msg.sender === "user"
                          ? "bg-indigo-600 text-white rounded-br-sm"
                          : "bg-slate-950 border border-slate-800 text-slate-200 rounded-bl-sm"
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 px-1">
                      {msg.channel} • {msg.timestamp}
                      {msg.statusTag ? ` • ${msg.statusTag}` : ""}
                    </span>
                  </div>
                ))}

                {loading && (
                  <div className="mr-auto bg-slate-950 border border-slate-800 px-4 py-2.5 rounded-2xl text-xs text-indigo-400">
                    ApexDesk AI is syncing Neon PostgreSQL, Google Sheets, Calendar, WhatsApp & Telegram...
                  </div>
                )}
              </div>

              {error && (
                <div className="mb-3 p-2.5 rounded-lg bg-rose-950/70 border border-rose-800 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <form onSubmit={handleSendMessage} className="pt-3 border-t border-slate-800 flex gap-2">
                <input
                  type="text"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  placeholder={`Message ApexDesk AI via ${selectedChannel}...`}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={!inputMessage.trim() || loading}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-sm font-semibold text-white transition"
                >
                  Send
                </button>
              </form>
            </section>
          </div>
        )}
      </main>

      {showTermsModal && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 text-slate-100 max-h-[85vh] overflow-y-auto shadow-2xl">
            <h3 className="text-lg font-bold text-indigo-400 mb-3">
              ApexDesk AI — Terms, Privacy & Refund Policy
            </h3>
            <ul className="list-disc pl-5 space-y-2.5 text-xs md:text-sm text-slate-300 leading-relaxed">
              <li>
                <strong className="text-white">Service Scope:</strong> ApexDesk AI provides automated lead capture, order processing, Google Calendar appointment scheduling, and multi-channel notifications across Web, WhatsApp, Telegram, and Gmail.
              </li>
              <li>
                <strong className="text-white">Data Privacy & Security:</strong> Contact details (Name, Phone, Email) submitted during interactions are stored securely in Neon PostgreSQL and Google Sheets strictly for service fulfillment. Phone numbers are masked in administrative alerts.
              </li>
              <li>
                <strong className="text-white">Acceptable Use:</strong> Users agree not to use the platform for unsolicited spam messages or violate WhatsApp/Telegram messaging policies.
              </li>
              <li>
                <strong className="text-white">Subscriptions & Refunds:</strong> A 7-day free trial is provided per business email. Commercial Monthly (₹999/mo) and Full App License (₹20,000) plans are activated upon payment verification via Razorpay and are non-refundable once activated unless a verified technical fault prevents service delivery.
              </li>
              <li>
                <strong className="text-white">Support Contact:</strong> For billing or technical support, contact{" "}
                <span className="text-indigo-400">saiuday8161@gmail.com</span>.
              </li>
            </ul>
            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  handleTermsChange(true);
                  setShowTermsModal(false);
                }}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
              >
                Accept & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
