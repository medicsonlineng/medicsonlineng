"use client";

import { useEffect, useRef, useState } from "react";
import PusherClient from "pusher-js";
import { toast } from "sonner";
import { getTicketStatusInfo, SupportTicketConst } from "@/lib/constants";

export interface SupportChatMsg {
  _id: string;
  sender_type: "USER" | "VENDOR" | "ADMIN";
  message: string;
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
}

export default function SupportChatClient({
  role,
  initialTicket,
  initialChats,
  pusherKey,
  pusherCluster = "ap2",
}: SupportChatClientProps) {
  const [ticket, setTicket] = useState(initialTicket);
  const [chats, setChats] = useState<SupportChatMsg[]>(initialChats);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chats]);

  useEffect(() => {
    const key = pusherKey || process.env.NEXT_PUBLIC_PUSHER_KEY;
    const cluster = pusherKey
      ? pusherCluster || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2"
      : process.env.NEXT_PUBLIC_PUSHER_CLUSTER || pusherCluster || "ap2";
    if (!key) return;

    const pusher = new PusherClient(key, { cluster });
    const channel = pusher.subscribe(`support.conversation.${ticket.token}`);
    channel.bind("support-conversation", (data: { chat?: SupportChatMsg }) => {
      if (data?.chat?._id) {
        setChats((prev) =>
          prev.some((c) => c._id === data.chat!._id) ? prev : [...prev, data.chat!]
        );
      }
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe(`support.conversation.${ticket.token}`);
      pusher.disconnect();
    };
  }, [ticket.token, pusherKey, pusherCluster]);

  const isOwnMessage = (senderType: string) => {
    if (role === "admin") return senderType === "ADMIN";
    if (role === "hospital") return senderType === "VENDOR";
    return senderType === "USER";
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || sending) return;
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
        toast.error(json?.message?.error?.[0] || "Failed to send message.");
        return;
      }
      if (json?.data?.chat) {
        setChats((prev) =>
          prev.some((c) => c._id === json.data.chat._id)
            ? prev
            : [...prev, json.data.chat]
        );
      }
      setMessage("");
    } finally {
      setSending(false);
    }
  };

  const handleSolve = async () => {
    const res = await fetch("/api/admin/support-tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "solve", token: ticket.token }),
    });
    const json = await res.json();
    if (res.ok) {
      setTicket((t) => ({ ...t, status: SupportTicketConst.SOLVED }));
      toast.success("Support ticket marked as solved!");
    } else {
      toast.error(json?.message?.error?.[0] || "Could not solve ticket.");
    }
  };

  const badge = getTicketStatusInfo(ticket.status);

  return (
    <div className="custom-card support-card mt-10">
      <div className="support-card-wrapper">
        <div className="card-header">
          <div className="card-header-user-area">
            <img
              className="avatar"
              src="/backend/images/default/profile-default.webp"
              alt={ticket.name}
            />
            <div className="card-header-user-content">
              <h6 className="title">{ticket.name}</h6>
              <span className="sub-title">
                Ticket ID: <span className="text--warning">#{ticket.token}</span>
              </span>
            </div>
          </div>
          <div className="info-btn" onClick={() => setMobileInfoOpen((v) => !v)}>
            <i className="las la-info-circle" />
          </div>
        </div>

        <div className="support-chat-area">
          <div className="chat-container messages">
            <ul>
              {chats.length === 0 ? (
                <li className="text-center text-muted py-4">No messages yet. Start the conversation below.</li>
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
                        src="/backend/images/default/profile-default.webp"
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

          {ticket.status !== SupportTicketConst.SOLVED ? (
            <form className="chat-form" onSubmit={handleSend}>
              <div className="publisher">
                <div className="chatbox-message-part">
                  <input
                    className="publisher-input message-input"
                    type="text"
                    placeholder="Write something..."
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
              This ticket has been marked as solved.
            </div>
          )}
        </div>
      </div>

      <div className={`support-profile-wrapper ${mobileInfoOpen ? "active" : ""}`}>
        <div className="support-profile-header">
          <h5 className="title">Support Details</h5>
          <div className="support-profile-close" onClick={() => setMobileInfoOpen(false)}>
            <i className="las la-times" />
          </div>
        </div>
        <div className="support-profile-body">
          <ul className="support-profile-list">
            <li>
              Subject : <span>{ticket.subject}</span>
            </li>
            <li>
              Description : <span>{ticket.desc || "N/A"}</span>
            </li>
            <li>
              Email : <span>{ticket.email}</span>
            </li>
            <li>
              Status : <span className={badge.class}>{badge.value}</span>
            </li>
            {ticket.attachments && ticket.attachments.length > 0 && (
              <li>
                Attachments :
                <div className="mt-2 d-flex flex-column gap-1">
                  {ticket.attachments.map((att, idx) => (
                    <a
                      key={idx}
                      href={`/api/files/signed?key=${encodeURIComponent(att.key)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text--base"
                    >
                      <i className="las la-paperclip me-1" />
                      {att.original_name}
                    </a>
                  ))}
                </div>
              </li>
            )}
          </ul>
          {role === "admin" && ticket.status !== SupportTicketConst.SOLVED && (
            <div className="mt-4">
              <button
                type="button"
                className="btn--base w-100"
                onClick={handleSolve}
              >
                Mark as Solved
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
