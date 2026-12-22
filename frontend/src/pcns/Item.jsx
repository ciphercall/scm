import React from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import NotificationIcon from "@/components/NotificationIcon";
import useFrontendNotifications from "@/hooks/useFrontendNotifications";
import { localizedText } from "@/pcns/normalize";
import { notifyError } from "@/lib/toast";

export function useIsBangla() {
  const { i18n } = useTranslation();
  return Boolean(i18n?.language?.startsWith("bn"));
}

/**
 * One inbox row: event icon, localized title/body, priority, time, unread dot
 * and mark-as-read. Clicking resolves the deep link through the backend.
 */
export default function Item({ item, compact = false, close }) {
  const { t } = useTranslation();
  const { open, markAsRead } = useFrontendNotifications();
  const bn = useIsBangla();
  const lang = bn ? "bn" : "en";
  const priorities = {
    critical: bn ? "জরুরি" : "Critical",
    high: bn ? "উচ্চ" : "High",
    normal: bn ? "সাধারণ" : "Normal",
    low: bn ? "কম" : "Low",
  };
  const title = localizedText(item.title, lang);
  const body = localizedText(item.body, lang);
  const unread = Boolean(item.unread);
  const markReadLabel = t("mainHeader.Mark as read", "Mark as read");

  return (
    <div
      className={
        "flex items-center gap-2 border-b border-slate-100 px-4 dark:border-slate-700 " +
        (unread ? "bg-blue-50/60 dark:bg-blue-950/30" : "")
      }
    >
      <button
        type="button"
        onClick={() => {
          close?.();
          open(item);
        }}
        className="pcns-row flex min-w-0 flex-1 items-start gap-3 py-4 text-left"
        data-unread={unread}
      >
        <NotificationIcon item={item} />
        <span className="pcns-copy min-w-0 flex-1 break-words">
          <span className="pcns-title flex items-center gap-2 text-sm text-slate-900 dark:text-white">
            {title}
            {unread && <span aria-label="Unread" className="pcns-dot" />}
          </span>
          <span className="mt-1 block text-sm text-slate-600 dark:text-slate-300">
            {body}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="pcns-priority" data-level={item.priority}>
              {priorities[item.priority] || item.priority}
            </span>
            {item.createdAt && (
              <time dateTime={item.createdAt}>
                {new Date(item.createdAt).toLocaleString(
                  bn ? "bn-BD" : "en-GB",
                  {
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                  },
                )}
              </time>
            )}
          </span>
        </span>
        {!compact && item.routeKey && item.recordId && (
          <ChevronRightIcon className="pcns-arrow h-4 w-4 shrink-0" />
        )}
      </button>
      {unread &&
        (compact ? (
          <span className="pcns-dot" aria-label="Unread" />
        ) : (
          <button
            type="button"
            title={markReadLabel}
            aria-label={markReadLabel}
            className="rounded-lg p-2 text-blue-600 hover:bg-blue-100"
            onClick={() => markAsRead(item.id).catch(notifyError)}
          >
            <CheckIcon className="h-5 w-5" />
          </button>
        ))}
    </div>
  );
}
