import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Avatar, Button, Grid, Layout, Space, Tooltip } from "antd";
import {
  DownOutlined,
  MenuOutlined,
  MoonOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  SunOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useGetIdentity } from "@refinedev/core";
import { useThemedLayoutContext } from "@refinedev/antd";
import { useLocation } from "react-router";
import { S } from "../i18n/fa";
import type { AdminIdentity } from "../lib/adminAccess";
import { RESOURCE_ENTRIES } from "../resources";
import type { ColorMode } from "../theme/appearance";
import "./AppHeader.css";

const CommandPalette = lazy(() =>
  import("./CommandPalette").then(({ CommandPalette }) => ({
    default: CommandPalette,
  })),
);
const ProfileDrawer = lazy(() =>
  import("./ProfileDrawer").then(({ ProfileDrawer }) => ({
    default: ProfileDrawer,
  })),
);

interface AppHeaderProps {
  colorMode: ColorMode;
  onToggleColorMode: () => void;
}

export const AppHeader = ({ colorMode, onToggleColorMode }: AppHeaderProps) => {
  const screens = Grid.useBreakpoint();
  const { setMobileSiderOpen } = useThemedLayoutContext();
  const isMobileNav = screens.lg === false;
  const location = useLocation();
  const { data: user } = useGetIdentity<AdminIdentity>();
  const [commandOpen, setCommandOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const activeResource = useMemo(
    () =>
      RESOURCE_ENTRIES.find(
        (entry) =>
          entry.path === location.pathname ||
          location.pathname.startsWith(`${entry.path}/`),
      ),
    [location.pathname],
  );

  const colorModeLabel =
    colorMode === "dark" ? S.common.switchToLight : S.common.switchToDark;
  const profileName = user?.name ?? user?.handle ?? S.app.adminFallback;
  const primaryRoleLabel =
    user?.roles?.map((r) => r.name).join(" · ") || S.app.adminFallback;

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  return (
    <Layout.Header className="app-header">
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        {isMobileNav && (
          <Button
            type="text"
            icon={<MenuOutlined />}
            aria-label={S.nav.openMenu}
            onClick={() => setMobileSiderOpen(true)}
          />
        )}
        <div className="app-header__context">
          <span className="app-header__context-icon">
            {activeResource?.icon ?? <SafetyCertificateOutlined />}
          </span>
          <span className="app-header__context-copy">
            <strong>{activeResource?.label ?? S.nav.dashboard}</strong>
            <small>{S.app.adminCenter}</small>
          </span>
        </div>
      </div>

      <Space size={screens.md ? "middle" : "small"}>
        <Button
          type="text"
          className="app-header__search"
          aria-label={S.nav.commandOpen}
          icon={<SearchOutlined />}
          onClick={() => setCommandOpen(true)}
        >
          {screens.md && (
            <>
              <span>{S.nav.commandOpen}</span>
              <kbd>{S.nav.keyboardShortcut}</kbd>
            </>
          )}
        </Button>

        <Tooltip title={colorModeLabel}>
          <Button
            type="text"
            aria-label={colorModeLabel}
            icon={colorMode === "dark" ? <SunOutlined /> : <MoonOutlined />}
            onClick={onToggleColorMode}
          />
        </Tooltip>

        <button
          type="button"
          className="app-header__profile"
          aria-label={S.profile.open}
          onClick={() => setProfileOpen(true)}
        >
          <Avatar
            size={36}
            src={user?.avatar}
            icon={!user?.avatar ? <UserOutlined /> : undefined}
          />
          <span className="app-header__profile-copy">
            <strong>{profileName}</strong>
            <small>{primaryRoleLabel}</small>
          </span>
          <DownOutlined style={{ fontSize: 11, color: "var(--vh-ink-muted)" }} />
        </button>
      </Space>

      {commandOpen && (
        <Suspense fallback={null}>
          <CommandPalette open onClose={() => setCommandOpen(false)} />
        </Suspense>
      )}
      {profileOpen && (
        <Suspense fallback={null}>
          <ProfileDrawer
            open
            user={user}
            onClose={() => setProfileOpen(false)}
          />
        </Suspense>
      )}
    </Layout.Header>
  );
};
