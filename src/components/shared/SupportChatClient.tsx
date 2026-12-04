"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import PusherClient from "pusher-js";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";
import { getTicketStatusInfo, SupportTicketConst } from "@/lib/constants";

export interface SupportChatMsg {
  _id: string;
  sender_type: "USER" | "VENDOR" | "ADMIN";
  message: string;
  sender_image?: string;
  createdAt: string;
}

export interface SupportTicketItem {
  _id: string;
  token: string;
  name: string;
  email: string;
  subject: string;
  desc?: string | null;
  status: number;
  attachments?: Array<{ key: string; original_name: string }>;
  createdAt: string;
}

interface SupportChatClientProps {
  role: "user" | "hospital" | "admin";
  initialTicket: SupportTicketItem;
  initialChats: SupportChatMsg[];
  pusherKey?: string;
  pusherCluster?: string;
  subjectAvatar?: string;
  ownAvatar?: string;
}

export default function SupportChatClient({
  role,
  initialTicket,
  initialChats,
  pusherKey,
  pusherCluster = "ap2",
  subjectAvatar = "/backend/images/default/profile-default.webp",
  ownAvatar = "/backend/images/default/profile-default.webp",
}: SupportChatClientProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [ticket, setTicket] = useState(initialTicket);
  const [chats, setChats] = useState<SupportChatMsg[]>(initialChats);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [solving, setSolving] = useState(false);
  const [solveConfirmOpen, setSolveConfirmOpen] = useState(false);
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const listHref =
    role === "admin"
      ? "/admin/support-ticket"
      : role === "hospital"
      ? "/hospitals/support-ticket"
      : "/user/support-ticket";

  const syncEndpoint =
    role === "admin"
      ? `/api/admin/support-tickets?token=${encodeURIComponent(ticket.token)}`
      : role === "hospital"
      ? `/api/hospitals/support-tickets?token=${encodeURIComponent(ticket.token)}`
      : `/api/user/support-tickets?token=${encodeURIComponent(ticket.token)}`;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chats]);

  useEffect(() => {
    const key = pusherKey || process.env.NEXT_PUBLIC_PUSHER_KEY;
    const cluster = pusherKey
      ? pusherCluster || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2"
      : process.env.NEXT_PUBLIC_PUSHER_CLUSTER || pusherCluster || "ap2";

    const syncFromServer = async () => {
      try {
        const res = await fetch(syncEndpoint, { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        const serverTicket = json?.data?.ticket;
        const serverChats = json?.data?.chats;
        if (serverTicket && typeof serverTicket.status === "number") {
          setTicket((prev) =>
            prev.status !== serverTicket.status ? { ...prev, status: serverTicket.status } : prev
          );
        }
        if (Array.isArray(serverChats)) {
          setChats((prev) => (serverChats.length !== prev.length ? serverChats : prev));
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    const pollIntervalMs = key ? 25000 : 5000;
    const pollTimer = setInterval(syncFromServer, pollIntervalMs);

    if (!key) {
      return () => clearInterval(pollTimer);
    }

    const pusher = new PusherClient(key, { cluster });
    const channel = pusher.subscribe(`support.conversation.${ticket.token}`);
    channel.bind(
      "support-conversation",
      (data: {
        chat?: SupportChatMsg;
        sender_image?: string;
        solved?: boolean;
        status?: number;
        ticket?: Partial<SupportTicketItem>;
      }) => {
        if (data?.chat?._id) {
          const incomingChat: SupportChatMsg = {
            ...data.chat,
            sender_image: data.sender_image || data.chat.sender_image,
          };
          setChats((prev) =>
            prev.some((c) => c._id === incomingChat._id) ? prev : [...prev, incomingChat]
          );
        }
        if (
          data?.solved ||
          data?.status === SupportTicketConst.SOLVED ||
          data?.ticket?.status === SupportTicketConst.SOLVED
        ) {
          setTicket((prev) => ({ ...prev, status: SupportTicketConst.SOLVED }));
        } else if (typeof data?.status === "number") {
          setTicket((prev) => ({ ...prev, status: data.status! }));
        }
      }
    );

    return () => {
      clearInterval(pollTimer);
      channel.unbind_all();
      pusher.unsubscribe(`support.conversation.${ticket.token}`);
      pusher.disconnect();
    };
  }, [ticket.token, pusherKey, pusherCluster, syncEndpoint]);

  const isOwnMessage = (senderType: string) => {
    if (role === "admin") return senderType === "ADMIN";
    if (role === "hospital") return senderType === "VENDOR";
    return senderType === "USER";
  };

  const resolveMsgAvatar = (c: SupportChatMsg) => {
    if (c.sender_image) return c.sender_image;
    return isOwnMessage(c.sender_type) ? ownAvatar : subjectAvatar;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || sending || ticket.status === SupportTicketConst.SOLVED) return;
    setSending(true);
    try {
      const endpoint =
        role === "admin"
          ? "/api/admin/support-tickets"
          : role === "hospital"
          ? "/api/hospitals/support-messages"
          : "/api/user/support-messages";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "reply",
          token: ticket.token,
          message: message.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to send message."));
        return;
      }
      if (json?.data?.chat) {
        setChats((prev) =>
          prev.some((c) => c._id === json.data.chat._id)
            ? prev
            : [...prev, { ...json.data.chat, sender_image: ownAvatar }]
        );
      }
      setTicket((prev) =>
        prev.status === SupportTicketConst.PENDING
          ? { ...prev, status: SupportTicketConst.ACTIVE }
          : prev
      );
      setMessage("");
    } finally {
      setSending(false);
    }
  };

  const handleSolve = async () => {
    setSolving(true);
    try {
      const res = await fetch("/api/admin/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "solve", token: ticket.token }),
      });
      const json = await res.json();
      if (res.ok) {
        setTicket((prev) => ({ ...prev, status: SupportTicketConst.SOLVED }));
        setSolveConfirmOpen(false);
        setMobileInfoOpen(false);
        toast.success(t("Support ticket marked as solved!"));
        router.refresh();
      } else {
        toast.error(json?.message?.error?.[0] || t("Could not close support ticket."));
      }
    } finally {
      setSolving(false);
    }
  };

  const badge = getTicketStatusInfo(ticket.status);
  const isSolved = ticket.status === SupportTicketConst.SOLVED;

  return (
    <div className="custom-card support-card mt-10">
      <div className="support-card-wrapper">
        <div className="card-header">
          <div className="card-header-user-area">
            <img
              className="avatar"
              src={subjectAvatar}
              alt={ticket.name}
            />
            <div className="card-header-user-content">
              <h6 className="title">
                {ticket.name}{" "}
                <span className={`${badge.class} ms-2`} style={{ fontSize: "10px" }}>
                  {badge.value}
                </span>
              </h6>
              <span className="sub-title">
                {t("Ticket ID")}: <span className="text--warning">#{ticket.token}</span>
              </span>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <Link href={listHref} className="btn btn-sm btn-outline-secondary">
              <i className="las la-arrow-left me-1" />
              {t("Back")}
            </Link>
            {role === "admin" && !isSolved && (
              <button
                type="button"
                className="btn btn-sm btn--danger"
                disabled={solving}
                onClick={() => setSolveConfirmOpen(true)}
              >
                <i className="las la-check-circle me-1" />
                {t("Mark as Solved")}
              </button>
            )}
            <div
              className="info-btn"
              role="button"
              tabIndex={0}
              title={t("Ticket Details")}
              onClick={() => setMobileInfoOpen((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setMobileInfoOpen((v) => !v);
              }}
            >
              <i className="las la-info-circle" />
            </div>
          </div>
        </div>

        <div className="support-chat-area">
          <div className="chat-container messages">
            <ul>
              {chats.length === 0 ? (
                <li className="text-center text-muted py-4">
                  {t("No messages yet. Start the conversation below.")}
                </li>
              ) : (
                chats.map((c) => {
                  const mine = isOwnMessage(c.sender_type);
                  return (
                    <li
                      key={c._id}
                      className={`media media-chat ${mine ? "media-chat-reverse sent" : "replies"}`}
                    >
                      <img
                        className="avatar"
                        src={resolveMsgAvatar(c)}
                        alt={c.sender_type}
                      />
                      <div className="media-body">
                        <p>{c.message}</p>
                      </div>
                    </li>
                  );
                })
              )}
              <div ref={bottomRef} />
            </ul>
          </div>

          {!isSolved ? (
            <form className="chat-form" onSubmit={handleSend}>
              <div className="publisher">
                <div className="chatbox-message-part">
                  <input
                    className="publisher-input message-input"
                    type="text"
                    placeholder={t("Write something...")}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </div>
                <div className="chatbox-send-part">
                  <button
                    type="submit"
                    className="chat-submit-btn"
                    disabled={sending}
                  >
                    <i className="lab la-telegram-plane" />
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="p-3 text-center text-success fw-bold border-top">
              <i className="las la-lock me-1" />
              {t("This ticket has been marked as solved and closed.")}
            </div>
          )}
        </div>
      </div>

      <div className={`support-profile-wrapper ${mobileInfoOpen ? "active" : ""}`}>
        <div className="support-profile-header">
          {role === "admin" ? (
            <div className="form-check form-switch m-0">
              <input
                className="form-check-input solve-checkbox"
                type="checkbox"
                id="ticket-solve-toggle"
                checked={isSolved}
                disabled={isSolved || solving}
                onChange={() => {
                  if (!isSolved) setSolveConfirmOpen(true);
                }}
              />
              <label className="form-check-label small fw-semibold" htmlFor="ticket-solve-toggle">
                {t("Mark as Solved")}
              </label>
            </div>
          ) : (
            <h5 className="title mb-0">{t("Support Details")}</h5>
          )}
          <div
            className="chat-cross-btn"
            role="button"
            tabIndex={0}
            aria-label={t("Close details drawer")}
            onClick={() => setMobileInfoOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") setMobileInfoOpen(false);
            }}
          >
            <i className="las la-times" />
          </div>
        </div>
        <div className="support-profile-body">
          <ul className="support-profile-list">
            <li>
              <strong>{t("Subject")}:</strong>
              <span>{ticket.subject}</span>
            </li>
            <li>
              <strong>{t("Description")}:</strong>
              <span>{ticket.desc || "N/A"}</span>
            </li>
            <li>
              <strong>{t("Email")}:</strong>
              <span>{ticket.email}</span>
            </li>
            <li>
              <strong>{t("Status")}:</strong>
              <span className={badge.class}>{badge.value}</span>
            </li>
            {ticket.attachments && ticket.attachments.length > 0 && (
              <li className="flex-column align-items-start">
                <strong>{t("Attachments")}:</strong>
                <div className="mt-2 d-flex flex-column gap-1 w-100">
                  {ticket.attachments.map((att, idx) => (
                    <a
                      key={idx}
                      href={`/api/files/signed?key=${encodeURIComponent(att.key)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text--base small"
                    >
                      <i className="las la-paperclip me-1" />
                      {att.original_name}
                    </a>
                  ))}
                </div>
              </li>
            )}
          </ul>
          {role === "admin" && !isSolved && (
            <div className="mt-4">
              <button
                type="button"
                className="btn--base bg--danger w-100"
                disabled={solving}
                onClick={() => setSolveConfirmOpen(true)}
              >
                <i className="las la-check-circle me-1" />
                {t("Close & Mark as Solved")}
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={solveConfirmOpen}
        onOpenChange={setSolveConfirmOpen}
        title={t("Close Support Ticket")}
        description={`${t("Are you sure you want to close ticket")} #${ticket.token} ${t("and mark it as solved? Neither party will be able to reply afterwards.")}`}
        confirmLabel={t("Solve Ticket")}
        danger={true}
        loading={solving}
        onConfirm={handleSolve}
      />
    </div>
  );
}
