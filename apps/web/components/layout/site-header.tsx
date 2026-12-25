"use client";

import { useTranslator } from "../ui/locale-provider";
import { ChatsCircleIcon, CompassIcon, HouseIcon, FilmStripIcon } from "@phosphor-icons/react";
import { Plus, Search, UserRound, Rocket } from "lucide-react";
import Image from "next/image";
import Link from "../ui/locale-link";
import { usePathname } from "../../lib/locale-navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import type { Maker } from "../../lib/types";
import { ThemeSwitcher } from "./theme-switcher";
import { LanguageSwitcher } from "./language-switcher";
import { Brand } from "./brand";
import { CommandSearch } from "./command-search";
import { track } from "../../lib/product-events";
import { MobileNavigation, tabRoutes } from "./mobile-navigation";
import { NavigationMore } from "./navigation-more";
import { AppBar } from "./app-bar";
import { season } from "../../lib/season";
import { FestiveToggle, HeaderLights } from "../season/christmas";

const links = [
  { href: "/", label: "Home", icon: HouseIcon },
  { href: "/projects", label: "Products", icon: CompassIcon },
  { href: "/explore", label: "Explore", icon: FilmStripIcon },
  { href: "/community", label: "Community", icon: ChatsCircleIcon },
  { href: "/deployments", label: "Deployments", icon: Rocket },
];

export function SiteHeader() {
  const t = useTranslator();
  const path = usePathname();
  const [maker, setMaker] = useState<Maker | null>(null);
  const [revision, setRevision] = useState(0);
  const [brokenAvatar, setBrokenAvatar] = useState("");
  const [search, setSearch] = useState(false);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const [firstPath] = useState(path);
  const [navigated, setNavigated] = useState(false);
  const tabRoute = tabRoutes.has(path);
  if (!navigated && path !== firstPath) setNavigated(true);
  const accountHref = maker ? "/profile" : "/login";
  const accountLabel = maker ? t("Profile") : t("Sign in");
  const avatar = maker?.avatarMimeType
    ? `/api/makers/${encodeURIComponent(maker.handle)}/avatar?v=${revision}`
    : "";
  const navigation = links.map(({ href, label, icon: Icon }) => (
    <Link key={href} href={href} aria-current={path === href ? "page" : href !== "/" && path.startsWith(`${href}/`) ? "location" : undefined}>
      <Icon size={17} aria-hidden />{t(label)}
    </Link>
  ));

  useEffect(() => {
    const authEvent = document.cookie.match(/(?:^|; )vh_auth_event=(sign_up|login)\.(google|github)(?:;|$)/);
    if (authEvent) {
      document.cookie = "vh_auth_event=; Path=/; Max-Age=0; SameSite=Lax";
      track(authEvent[1] === "sign_up" ? "sign_up" : "login", { method: authEvent[2] });
    }
    let request = 0;
    async function refresh() {
      const current = ++request;
      const profile = await api<Maker | null>("/auth/me").catch(() => null);
      if (current !== request) return;
      setMaker(profile);
      setRevision(current);
    }
    refresh();
    window.addEventListener("vhouse:session", refresh);
    return () => {
      request++;
      window.removeEventListener("vhouse:session", refresh);
    };
  }, []);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearch(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <>
      <header className="site-header" data-home={path === "/" || undefined} data-subroute={tabRoute ? undefined : ""}>
        {!tabRoute && <AppBar path={path} canGoBack={navigated} onSearch={() => setSearch(true)} />}
        <div className="shell header-inner">
          <Brand />
          <nav aria-label={t("Main navigation")} className="site-nav">
            {navigation}
            <NavigationMore path={path} selected={!links.some(link => path === link.href || (link.href !== "/" && path.startsWith(`${link.href}/`)))} onSearch={() => setSearch(true)} />
          </nav>
          <div className="header-actions">
            <div className="header-tools">
              <button ref={searchTrigger} className="icon-button search-trigger" type="button" aria-label={t("Search")} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={() => setSearch(true)}>
                <Search size={17} aria-hidden />
              </button>
              {season && <FestiveToggle />}
              <ThemeSwitcher />
              <LanguageSwitcher />
            </div>
            <Link className="account-link" href={accountHref} aria-label={accountLabel}
              aria-current={path === accountHref ? "page" : undefined}>
              {maker ? (
                <span className="header-avatar" aria-hidden>
                  {avatar && avatar !== brokenAvatar
                    ? <Image key={avatar} src={avatar} alt="" width={34} height={34} unoptimized onError={() => setBrokenAvatar(avatar)} />
                    : Array.from(maker.name.trim() || maker.handle)[0]?.toUpperCase()}
                </span>
              ) : (
                <><UserRound size={18} aria-hidden /><span>{accountLabel}</span></>
              )}
            </Link>
            <Link className="button primary header-submit" href="/submit" aria-label={t("New project")}>
              <Plus size={19} aria-hidden /><span>{t("New project")}</span>
            </Link>
          </div>
          <button className="search-bar" type="button" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={() => setSearch(true)}>
            <Search size={18} aria-hidden /><span>{t("Search projects, builders and posts…")}</span>
          </button>
        </div>
        {season && <HeaderLights />}
        {search && <CommandSearch trigger={searchTrigger} onClose={() => setSearch(false)} />}
      </header>
      {tabRoute && <MobileNavigation path={path} />}
    </>
  );
}
