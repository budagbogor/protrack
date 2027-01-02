import { useState } from "react";
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Mail,
  MessageCircle,
  Trash2,
  X,
} from "lucide-react";
import type { TeamNotification } from "../types/actionPlan";
import { useLanguage } from "../i18n/LanguageContext";

interface NotificationDrawerProps {
  isOpen: boolean;
  notifications: TeamNotification[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
}

export function NotificationDrawer({
  isOpen,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onDelete,
}: NotificationDrawerProps) {
  const { t } = useLanguage();
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "denied"
  );

  if (!isOpen) return null;

  const requestPushPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Notifikasi & Push Reminder Tim"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Notifikasi &amp; Push Tim ({unreadCount} baru)
              </h2>
              <p className="text-[11px] text-slate-500">
                {t(
                  "Peringatan jadwal, pengingat, dan notifikasi tim.",
                  "Schedule alerts, reminders, and team notifications."
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel notifikasi"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-white">
          {"Notification" in (typeof window !== "undefined" ? window : {}) &&
          browserPerm !== "granted" ? (
            <button
              type="button"
              onClick={() => void requestPushPermission()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
            >
              <BellRing className="w-3 h-3" />
              Aktifkan Push Browser
            </button>
          ) : (
            <span className="text-[11px] text-emerald-700 font-medium">
              {browserPerm === "granted"
                ? "Push browser aktif"
                : "Push browser nonaktif"}
            </span>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-blue-600 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Tandai semua dibaca
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <Bell className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-xs font-medium text-slate-600">
                Belum ada push notifikasi
              </p>
              <p className="text-[11px] text-slate-400">
                {t(
                  "Buka menu Analisis & Pengingat untuk menjalankan evaluasi risiko dan mengirim notifikasi ke anggota tim.",
                  "Open Analysis & Reminders to evaluate schedule risks and send notifications to team members."
                )}
              </p>
            </div>
          ) : (
            notifications.map((n) => {
              const barColor =
                n.severity === "critical"
                  ? "bg-red-500"
                  : n.severity === "warning"
                  ? "bg-amber-500"
                  : "bg-blue-500";
              const waPhone = (n.recipientPhone || "").replace(/[^0-9]/g, "");
              const waHref = waPhone
                ? `https://wa.me/${waPhone}?text=${encodeURIComponent(n.message)}`
                : `https://wa.me/?text=${encodeURIComponent(n.message)}`;
              const mailHref = `mailto:${encodeURIComponent(n.recipientEmail || "")}?subject=${encodeURIComponent(n.title)}&body=${encodeURIComponent(n.message)}`;

              return (
                <div
                  key={n.id}
                  className={`p-4 flex gap-3 ${n.read ? "bg-white" : "bg-blue-50/35"}`}
                >
                  <div className={`w-1 rounded-full shrink-0 ${barColor}`} />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">
                          {n.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Untuk: <strong className="text-slate-700">{n.recipientName}</strong>{" "}
                          ({n.department})
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                        {new Date(n.createdAt).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">
                      {n.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100"
                      >
                        <MessageCircle className="w-3 h-3" />
                        WhatsApp
                      </a>
                      <a
                        href={mailHref}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                      >
                        <Mail className="w-3 h-3" />
                        Email
                      </a>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Dibaca
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDelete(n.id)}
                        className="ml-auto p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Hapus notifikasi"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
