"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Menu,
  Receipt,
  MessageCircle,
  Search,
  Settings,
  Shield,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { useT } from "./messages";
import { Avatar } from "./ui";
import { authClient } from "@/lib/auth-client";

type NavItem = {
  href: string;
  label: string;
  icon: "overview" | "patients" | "schedule" | "invoices" | "claims" | "members" | "roles" | "settings" | "audit" | "whatsapp" | "account" | "operator";
};

const icons = {
  overview: LayoutDashboard,
  patients: Users,
  schedule: CalendarDays,
  invoices: Receipt,
  claims: Wallet,
  members: Users,
  roles: Shield,
  settings: Settings,
  audit: ClipboardList,
  whatsapp: MessageCircle,
  account: UserRound,
  operator: LayoutDashboard,
};

export function WorkspaceShell({
  practiceName,
  userName,
  userId,
  slug,
  items,
  practices,
  locale,
  demo,
  children,
}: {
  practiceName: string;
  userName: string;
  userId: string;
  slug: string;
  items: NavItem[];
  practices: { slug: string; name: string }[];
  locale: string;
  demo: boolean;
  children: React.ReactNode;
}) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [command, setCommand] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommand(true);
      }
      if (event.key === "Escape") {
        setCommand(false);
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(
    () => items.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
    [items, query],
  );

  return (
    <div className="app-shell" data-locale={locale}>
      <a className="skip-link" href="#content">
        {t("app.skip")}
      </a>
      {open ? (
        <button type="button" className="nav-backdrop" aria-label={t("nav.closeMenu")} onClick={() => setOpen(false)} />
      ) : null}
      <aside className={`sidebar${open ? " open" : ""}`} id="practice-navigation">
        <div className="brand">
          <div className="brand-name">{practiceName}</div>
          <div className="brand-meta">{userName}</div>
        </div>
        {practices.length > 1 ? (
          <label className="switcher">
            <span className="sr-only">{t("nav.switchPractice")}</span>
            <select
              value={slug}
              aria-label={t("nav.switchPractice")}
              onChange={(event) => {
                router.push(`/p/${event.target.value}`);
                router.refresh();
              }}
            >
              {practices.map((practice) => (
                <option key={practice.slug} value={practice.slug}>
                  {practice.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <nav className="nav-section" aria-label={t("nav.practice")}>
          {items.map((item) => {
            const Icon = icons[item.icon];
            const current = pathname === item.href || (item.href !== `/p/${slug}` && item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} className="nav-item" aria-current={current ? "page" : undefined} onClick={() => setOpen(false)}>
                <Icon size={16} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <Link href="/account" className="nav-item" aria-current={pathname === "/account" ? "page" : undefined}>
            <UserRound size={16} />
            {t("account.title")}
          </Link>
          <div className="row">
            <Avatar id={userId} name={userName} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                await authClient.signOut();
                router.push("/sign-in");
                router.refresh();
              }}
            >
              {t("auth.signOut")}
            </button>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button
            type="button"
            className="btn-icon mobile-nav-toggle"
            aria-label={open ? t("nav.closeMenu") : t("nav.menu")}
            aria-expanded={open}
            aria-controls="practice-navigation"
            onClick={() => setOpen((value) => !value)}
          >
            <Menu size={18} />
          </button>
          {items.some((item) => item.icon === "patients") ? (
            <form className="topbar-search search-wrap" action={`/p/${slug}/patients`} method="get">
              <Search size={15} />
              <input className="input-pill has-icon" name="q" placeholder={t("nav.search")} aria-label={t("nav.search")} />
              <button className="btn btn-secondary btn-sm" type="submit">
                {t("common.search")}
              </button>
            </form>
          ) : (
            <div className="topbar-search" />
          )}
          <div className="topbar-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCommand(true)} aria-label={t("nav.command")}>
              <FileText size={15} />
            </button>
            <Link className="btn btn-ghost btn-sm" href="/account">
              {t("account.title")}
            </Link>
          </div>
        </header>
        <main id="content" className="page">
          {demo ? <div className="banner banner-warning">{t("app.demoBanner")}</div> : null}
          {children}
        </main>
      </div>
      {command ? (
        <div className="command-root">
          <div className="drawer-overlay" onClick={() => setCommand(false)} />
          <div className="command-panel" role="dialog" aria-modal="true" aria-label={t("nav.command")}>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("command.placeholder")}
              aria-label={t("command.placeholder")}
            />
            <div className="command-list">
              <div className="nav-label">{t("command.pages")}</div>
              {filtered.length === 0 ? <p className="muted">{t("command.empty")}</p> : null}
              {filtered.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  className="command-item"
                  onClick={() => {
                    setCommand(false);
                    router.push(item.href);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
