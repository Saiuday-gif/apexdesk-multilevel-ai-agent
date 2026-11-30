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
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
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

    setActiveEmail(cleanEmail);

    // Unlimited Lifetime Access exclusively for Admin (saiuday8161@gmail.com)
    if (cleanEmail === ADMIN_EMAIL) {
      setIsAdminUser(true);
      setIsTrialActive(true);
      setDaysLeft(9999);
      setExpiryDateStr("Lifetime Unlimited");
      return;
    }

    setIsAdminUser(false);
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
              {isAdminUser ? "Admin Master Access" : "7-Day Free Trial Access"}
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
                className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:cursor-not
