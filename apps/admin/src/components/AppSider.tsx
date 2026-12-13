import { useMemo, useRef, useState } from "react";
import type { ComponentProps, CSSProperties, PointerEvent, ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useThemedLayoutContext, type ThemedSiderV2 } from "@refinedev/antd";
import { useGetIdentity, useLogout } from "@refinedev/core";
import { Button, Drawer, Grid, Input, Tooltip } from "antd";
import {
  DashboardOutlined,
  DownOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PushpinFilled,
  PushpinOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { S } from "../i18n/fa";
import { filterAccessibleResources, type AdminIdentity } from "../lib/adminAccess";
import {
  clampSiderWidth,
  OPEN_SECTIONS_STORAGE_KEY,
  parseOpenSections,
  parsePinnedResources,
  parseStoredSiderWidth,
  PINNED_RESOURCES_STORAGE_KEY,
  readStorage,
  SIDER_WIDTH_STORAGE_KEY,
  toggleOpenSection,
  togglePinnedResource,
  writeStorage,
} from "../lib/siderStorage";
import {
  DOMAIN_PRESENTATION,
  RESOURCE_ENTRIES,
  type AdminDomain,
} from "../resources";
import "./AppSider.css";

type AppSiderProps = ComponentProps<typeof ThemedSiderV2>;

interface NavItem {
  id: string;
  path: string;
  label: string;
  icon: ReactNode;
  isActive: (pathname: string) => boolean;
}

const DOMAIN_ORDER = Object.keys(DOMAIN_PRESENTATION) as AdminDomain[];
const PINNABLE_IDS = RESOURCE_ENTRIES.map((entry) => entry.name);

export const AppSider = ({ Title }: AppSiderProps) => {
  const location = useLocation();
  const pathname = location.pathname;
  const breakpoint = Grid.useBreakpoint();
  const isMobile = breakpoint.lg === undefined ? false : !breakpoint.lg;
  const {
    siderCollapsed,
    setSiderCollapsed,
    mobileSiderOpen,
    setMobileSiderOpen,
  } = useThemedLayoutContext();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const { mutate: logout, isLoading: isLoggingOut } = useLogout();

  const [query, setQuery] = useState("");
  const [pinnedIds, setPinnedIds] = useState<string[]>(() =>
    parsePinnedResources(readStorage(PINNED_RESOURCES_STORAGE_KEY), PINNABLE_IDS),
  );
  const [openSections, setOpenSections] = useState<string[]>(
    () =>
      parseOpenSections(readStorage(OPEN_SECTIONS_STORAGE_KEY), DOMAIN_ORDER) ?? [
        "content",
        "community",
      ],
  );
  const [siderWidth, setSiderWidth] = useState(() =>
    parseStoredSiderWidth(readStorage(SIDER_WIDTH_STORAGE_KEY)),
  );
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const visibleEntries = useMemo(
    () => filterAccessibleResources(RESOURCE_ENTRIES, identity),
    [identity],
  );

  const entryMap = useMemo(
    () => new Map(visibleEntries.map((entry) => [entry.name, entry])),
    [visibleEntries],
  );

  const pinnedItems = useMemo(
    () =>
      pinnedIds
        .map((id) => entryMap.get(id))
        .filter((item): item is (typeof visibleEntries)[number] => Boolean(item)),
    [entryMap, pinnedIds],
  );

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DOMAIN_ORDER.map((domain) => {
      const items: NavItem[] = visibleEntries
        .filter((entry) => entry.domain === domain)
        .filter(
          (entry) =>
            !q ||
            entry.label.toLowerCase().includes(q) ||
            entry.name.toLowerCase().includes(q),
        )
        .map((entry) => ({
          id: entry.name,
          path: entry.path,
          label: entry.label,
          icon: entry.icon,
          isActive: (p: string) => p === entry.path || p.startsWith(`${entry.path}/`),
        }));
      return {
        key: domain,
        ...DOMAIN_PRESENTATION[domain],
        items,
      };
    }).filter((section) => section.items.length > 0);
  }, [query, visibleEntries]);

  const handleTogglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = togglePinnedResource(prev, id);
      writeStorage(PINNED_RESOURCES_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleToggleSection = (key: string) => {
    setOpenSections((prev) => {
      const next = toggleOpenSection(prev, key);
      writeStorage(OPEN_SECTIONS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const startResize = (e: PointerEvent<HTMLDivElement>) => {
    if (siderCollapsed) return;
    resizeRef.current = { startX: e.clientX, startWidth: siderWidth };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveResize = (e: PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    const delta = resizeRef.current.startX - e.clientX;
    const nextWidth = clampSiderWidth(resizeRef.current.startWidth + delta);
    setSiderWidth(nextWidth);
    writeStorage(SIDER_WIDTH_STORAGE_KEY, String(nextWidth));
  };

  const endResize = () => {
    resizeRef.current = null;
  };

  const closeMobile = () => {
    if (isMobile) setMobileSiderOpen(false);
  };

  const renderPanel = (rail: boolean) => (
    <div className={`app-sider-panel ${rail ? "app-sider-panel--rail" : ""}`}>
      <div className="app-sider-panel__brand">
        {Title ? <Title collapsed={rail} /> : null}
        {!isMobile && (
          <Tooltip title={rail ? S.app.expandMenu : S.app.collapseMenu}>
            <Button
              type="text"
              size="small"
              icon={rail ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setSiderCollapsed(!siderCollapsed)}
            />
          </Tooltip>
        )}
      </div>

      {rail ? (
        <div className="app-sider-rail-list">
          <Tooltip title={S.nav.dashboard} placement="left">
            <Link
              to="/"
              className={`app-sider-rail-item ${pathname === "/" ? "is-active" : ""}`}
            >
              <DashboardOutlined />
            </Link>
          </Tooltip>
          {visibleEntries.map((entry) => (
            <Tooltip key={entry.name} title={entry.label} placement="left">
              <Link
                to={entry.path}
                className={`app-sider-rail-item ${
                  pathname === entry.path || pathname.startsWith(`${entry.path}/`)
                    ? "is-active"
                    : ""
                }`}
              >
                {entry.icon}
              </Link>
            </Tooltip>
          ))}
        </div>
      ) : (
        <>
          <div className="app-sider-panel__search">
            <Input
              allowClear
              size="small"
              prefix={<SearchOutlined />}
              placeholder={S.nav.searchNav}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="app-sider-panel__scroll">
            <ul className="app-sider-list">
              <li className={`app-nav-row ${pathname === "/" ? "is-active" : ""}`}>
                <Link to="/" className="app-nav-link" onClick={closeMobile}>
                  <span className="app-nav-link__icon">
                    <DashboardOutlined />
                  </span>
                  <span className="app-nav-link__label">{S.nav.dashboard}</span>
                </Link>
              </li>
            </ul>

            {pinnedItems.length > 0 && !query.trim() && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "var(--vh-ink-muted)",
                    padding: "4px 10px",
                  }}
                >
                  {S.nav.pinned}
                </div>
                <ul className="app-sider-list">
                  {pinnedItems.map((item) => {
                    const active =
                      pathname === item.path || pathname.startsWith(`${item.path}/`);
                    return (
                      <li key={`pin-${item.name}`} className={`app-nav-row ${active ? "is-active" : ""}`}>
                        <Link to={item.path} className="app-nav-link" onClick={closeMobile}>
                          <span className="app-nav-link__icon">{item.icon}</span>
                          <span className="app-nav-link__label">{item.label}</span>
                        </Link>
                        <button
                          type="button"
                          className="app-nav-pin app-nav-pin--active"
                          aria-label={S.nav.unpin}
                          onClick={() => handleTogglePin(item.name)}
                        >
                          <PushpinFilled />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {sections.map((section) => {
              const isOpen = query.trim().length > 0 || openSections.includes(section.key);
              return (
                <div key={section.key}>
                  <button
                    type="button"
                    className="app-sider-section-header"
                    onClick={() => handleToggleSection(section.key)}
                  >
                    <span className="app-sider-section-title">
                      {section.icon}
                      <span>{section.label}</span>
                    </span>
                    <DownOutlined
                      style={{
                        fontSize: 10,
                        transform: isOpen ? "rotate(0deg)" : "rotate(90deg)",
                        transition: "transform 0.16s ease",
                      }}
                    />
                  </button>
                  {isOpen && (
                    <ul className="app-sider-list">
                      {section.items.map((item) => {
                        const active = item.isActive(pathname);
                        const pinned = pinnedIds.includes(item.id);
                        return (
                          <li key={item.id} className={`app-nav-row ${active ? "is-active" : ""}`}>
                            <Link to={item.path} className="app-nav-link" onClick={closeMobile}>
                              <span className="app-nav-link__icon">{item.icon}</span>
                              <span className="app-nav-link__label">{item.label}</span>
                            </Link>
                            <button
                              type="button"
                              className={`app-nav-pin ${pinned ? "app-nav-pin--active" : ""}`}
                              aria-label={pinned ? S.nav.unpin : S.nav.pin}
                              onClick={() => handleTogglePin(item.id)}
                            >
                              {pinned ? <PushpinFilled /> : <PushpinOutlined />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="app-sider-panel__footer">
        {rail ? (
          <Tooltip title={S.nav.logout} placement="left">
            <Button
              type="text"
              danger
              icon={<LogoutOutlined />}
              loading={isLoggingOut}
              onClick={() => logout()}
            />
          </Tooltip>
        ) : (
          <Button
            type="text"
            danger
            block
            icon={<LogoutOutlined />}
            loading={isLoggingOut}
            onClick={() => logout()}
          >
            {S.nav.logout}
          </Button>
        )}
      </div>

      {!rail && !isMobile && (
        <div
          className="app-sider-resize-handle"
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
        />
      )}
    </div>
  );

  if (isMobile) {
    return (
      <Drawer
        open={mobileSiderOpen}
        onClose={() => setMobileSiderOpen(false)}
        placement="right"
        width={280}
        styles={{ body: { padding: 0 } }}
        closable={false}
      >
        {renderPanel(false)}
      </Drawer>
    );
  }

  const width = siderCollapsed ? 76 : siderWidth;

  return (
    <aside
      className="app-sider-shell"
      style={{ "--app-sider-width": `${width}px` } as CSSProperties}
    >
      {renderPanel(siderCollapsed)}
    </aside>
  );
};
