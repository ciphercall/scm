import React from "react";
import { useTranslation } from "react-i18next";
import { Menu } from "@headlessui/react";
import {
  BellIcon,
  ArrowRightIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import Item from "@/pcns/Item";
import useFrontendNotifications from "@/hooks/useFrontendNotifications";
import "@/pages/utility/notifications.css";

/**
 * Header bell: latest 5 inbox rows, unread badge, mark-all-read, "View all"
 * and (for notification managers) the rule editor link.
 *
 * Reads from NotificationProvider, so it works in both live (`/api/v2/pcns/*`)
 * and demo (localStorage) mode.
 */
export default function Notification() {
  const { t, i18n } = useTranslation();
  const {
    loading,
    error,
    notifications,
    unreadCount,
    markAllAsRead,
    context,
  } = useFrontendNotifications();
  const title = t("mainHeader.Notifications", "Notifications");
  const count = Number(unreadCount || 0).toLocaleString(i18n.language);
  return (
    <Menu as="div" className="pcns pcns-menu">
      <Menu.Button className="pcns-bell" aria-label={title + " (" + count + ")"}>
        <BellIcon key={unreadCount} />
        {unreadCount > 0 && <span>{unreadCount > 99 ? "99+" : count}</span>}
      </Menu.Button>
      <Menu.Items className="pcns-panel pcns-popup">
        <div className="pcns-popup-head">
          <strong>{title}</strong>
          {unreadCount > 0 && (
            <>
              <span className="pcns-count">{count}</span>
              <Menu.Item>
                <button className="pcns-read" onClick={() => markAllAsRead()}>
                  <CheckIcon />
                  {t("mainHeader.Mark all read", "Mark all read")}
                </button>
              </Menu.Item>
            </>
          )}
        </div>
        <div className="pcns-feed">
          {notifications.slice(0, 5).map((item) => (
            <Menu.Item key={item.id}>
              {({ close }) => <Item item={item} compact close={close} />}
            </Menu.Item>
          ))}
          {(error || loading || !notifications.length) && (
            <p className="pcns-message">
              {error
                ? "Inbox unavailable"
                : loading
                  ? "Loading…"
                  : t("mainHeader.No notifications available", "No notifications available")}
            </p>
          )}
        </div>
        <Menu.Item>
          <Link to="/notifications" className="pcns-more">
            {t("mainHeader.View all", "View all")} <ArrowRightIcon />
          </Link>
        </Menu.Item>
        {context?.manage && (
          <Menu.Item>
            <Link to="/notifications/rules" className="pcns-more">
              {t("mainHeader.Notification rules", "Notification rules")}
            </Link>
          </Menu.Item>
        )}
      </Menu.Items>
    </Menu>
  );
}
