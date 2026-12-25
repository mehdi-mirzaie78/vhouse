"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Compass, LayoutDashboard, MessageCircle, MoreHorizontal, Plug, Rocket, Search, Sparkles, Users, Wrench, X, Bookmark, Bell, Mail, Plus, UserRound } from "lucide-react";
import Link from "../ui/locale-link";
import { useTranslator } from "../ui/locale-provider";
import { ThemeSwitcher } from "./theme-switcher";
import { LanguageSwitcher } from "./language-switcher";

export const navigationGroups = [
  { title: "Discover", items: [
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/builders", label: "Builders", icon: Users },
    { href: "/tools", label: "Tools", icon: Wrench },
    { href: "/tools/advisor", label: "AI tool advisor", icon: Sparkles },
    { href: "/blog", label: "Blog", icon: BookOpen },
    { href: "/setups", label: "Setups", icon: LayoutDashboard },
    { href: "/podcast", label: "Podcast", icon: BookOpen },
    { href: "/launches", label: "Launches", icon: Rocket },
  ] },
  { title: "Build and launch", items: [
    { href: "/deployments", label: "Deployments", icon: Rocket },
    { href: "/mcp", label: "AI assistant · MCP", icon: Plug },
    { href: "/submit", label: "New project", icon: Plus },
    { href: "/build-board", label: "Build board", icon: LayoutDashboard },
    { href: "/ideas", label: "Ideas", icon: Compass },
    { href: "/community?tab=help", label: "Help requests", icon: MessageCircle },
  ] },
  { title: "Your workspace", items: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/profile", label: "Profile", icon: UserRound },
    { href: "/saved", label: "Saved", icon: Bookmark },
    { href: "/following", label: "Following", icon: Users },
    { href: "/peer-groups", label: "Peer groups", icon: Users },
    { href: "/messages", label: "Messages", icon: Mail },
    { href: "/notifications", label: "Notifications", icon: Bell },
  ] },
];

export function NavigationMore({ path, className = "nav-more-trigger", selected, children, onSearch }: {
  path: string; className?: string; selected?: boolean; children?: ReactNode; onSearch?: () => void;
}) {
  const t = useTranslator();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const filter = useRef<HTMLInputElement>(null);
  const openedPath = useRef(path);
  useEffect(() => { if (path !== openedPath.current) { setOpen(false); openedPath.current = path; } }, [path]);
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    filter.current?.focus();
    const returnTo = trigger.current;
    return () => { dialog.current?.close(); if (returnTo?.isConnected) returnTo.focus({ preventScroll: true }); };
  }, [open]);
  useEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 850px)");
    const close = () => setOpen(false);
    breakpoint.addEventListener("change", close);
    return () => breakpoint.removeEventListener("change", close);
  }, []);
  const normalize = (v: string) => v.toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]/g,"");
  const groups = navigationGroups.map(group => ({ ...group, items: group.items.filter(item => normalize(`${t(item.label)} ${item.label}`).includes(normalize(query))) })).filter(group => group.items.length);
  return <>
    <button ref={trigger} type="button" className={className} aria-label={t("More navigation")} aria-haspopup="dialog" aria-expanded={open} data-selected={selected ? "" : undefined}
      onClick={() => { setQuery(""); setOpen(true); }}>
      {children ?? <><MoreHorizontal size={20} aria-hidden /><span>{t("More")}</span></>}
    </button>
    {open && <dialog ref={dialog} className="navigation-dialog" aria-labelledby="navigation-dialog-title" onCancel={() => setOpen(false)} onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div className="navigation-dialog-heading"><div><h2 id="navigation-dialog-title">{t("All of V-House")}</h2><p>{t("Discover, build, and manage your work.")}</p></div><button type="button" className="icon-button" aria-label={t("Close navigation")} onClick={() => setOpen(false)}><X size={20} aria-hidden /></button></div>
      <label className="navigation-filter"><Search size={18} aria-hidden /><input ref={filter} type="search" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); setOpen(false); } }} placeholder={t("Find a section…")} aria-label={t("Find a section")} /></label>
      <nav className="navigation-groups" aria-label={t("All sections")}>{groups.map(group => <section key={group.title}><h3>{t(group.title)}</h3><div>{group.items.map(({href,label,icon:Icon}) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={path === href.split('?')[0] ? "page" : path.startsWith(`${href}/`) ? "location" : undefined}><Icon size={19} aria-hidden /><span>{t(label)}</span></Link>)}</div></section>)}</nav>
      {!groups.length && <p role="status" className="navigation-empty">{t("No matching sections. Try another name.")}</p>}
      <div className="navigation-preferences"><span>{t("Preferences")}</span><ThemeSwitcher /><LanguageSwitcher />{onSearch && <button className="button" type="button" onClick={() => { setOpen(false); onSearch(); }}><Search size={16} aria-hidden />{t("Search")}</button>}</div>
    </dialog>}
  </>;
}
