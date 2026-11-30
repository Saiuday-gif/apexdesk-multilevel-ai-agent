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

  const isAdmin = activeEmail === ADMIN_EMAIL;

  const evaluateTrialStatus = (userEmail: string) => {
    const cleanEmail = userEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    setActiveEmail(cleanEmail);

    if (cleanEmail === "saiuday8161@gmail.com") {
       setActiveEmail(cleanEmail);
       setDaysLeft(999);
       setIsTrialActive(true);
       setExpiryDateStr("Lifetime Admin Access");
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
    a.
