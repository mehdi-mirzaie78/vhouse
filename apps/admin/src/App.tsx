import { lazy, Suspense, useMemo } from "react";
import { Authenticated, Refine, useGetIdentity } from "@refinedev/core";
import { ThemedLayoutV2, useNotificationProvider } from "@refinedev/antd";
import routerProvider, { CatchAllNavigate, NavigateToResource } from "@refinedev/react-router";
import { BrowserRouter, Outlet, Route, Routes } from "react-router";
import { App as AntdApp, ConfigProvider, Result, Spin } from "antd";
import faIR from "antd/locale/fa_IR";
import { AppBreadcrumb } from "./components/AppBreadcrumb";
import { AppHeader } from "./components/AppHeader";
import { AppSider } from "./components/AppSider";
import { Title } from "./components/Title";
import { S } from "./i18n/fa";
import { i18nProvider } from "./i18n/provider";
import { canAccessResource, type AdminIdentity } from "./lib/adminAccess";
import { readStorage, SIDER_COLLAPSED_STORAGE_KEY, writeStorage } from "./lib/siderStorage";
import { LoginPage } from "./pages/login";
import { NotFoundPage } from "./pages/not-found";
import { authProvider } from "./providers/authProvider";
import { dataProvider } from "./providers/dataProvider";
import { RESOURCE_ENTRIES, resources, type ResourceEntry } from "./resources";
import { AppearanceProvider, useAppearance } from "./theme/appearance";
import { getVhouseTheme } from "./theme/vhouse";

const DashboardPage = lazy(() =>
  import("./pages/dashboard").then(({ DashboardPage }) => ({ default: DashboardPage })),
);

const RouteLoadingFallback = () => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      minHeight: 260,
      color: "var(--vh-ink-muted)",
    }}
  >
    <Spin size="large" />
    <span>{S.common.loading}</span>
  </div>
);

const AdminResourceRoute = ({ entry }: { entry: ResourceEntry }) => {
  const { data: identity, isLoading } = useGetIdentity<AdminIdentity>();
  if (isLoading) return <RouteLoadingFallback />;
  if (!canAccessResource(entry.name, identity)) {
    return (
      <Result
        status="403"
        title="عدم دسترسی"
        subTitle="نقش‌های فعلی شما مجوز مشاهده این بخش را ندارند."
      />
    );
  }
  return <>{entry.element}</>;
};

const DashboardRoute = () => {
  const { data: identity, isLoading } = useGetIdentity<AdminIdentity>();
  if (isLoading) return <RouteLoadingFallback />;
  if (!canAccessResource("dashboard", identity)) {
    return (
      <Result
        status="403"
        title="خوش آمدید"
        subTitle="برای دسترسی به آمارهای داشبورد، مجوز dashboard.read لازم است."
      />
    );
  }
  return <DashboardPage />;
};

const AppContent = () => {
  const { colorMode, resolvedTheme, toggleColorMode } = useAppearance();
  const theme = useMemo(
    () => getVhouseTheme(colorMode, resolvedTheme),
    [colorMode, resolvedTheme],
  );

  const Header = () => (
    <AppHeader colorMode={colorMode} onToggleColorMode={toggleColorMode} />
  );

  return (
    <ConfigProvider direction="rtl" locale={faIR} theme={theme}>
      <AntdApp>
        <Refine
          dataProvider={dataProvider}
          authProvider={authProvider}
          i18nProvider={i18nProvider}
          routerProvider={routerProvider}
          notificationProvider={useNotificationProvider}
          resources={resources}
          options={{
            syncWithLocation: true,
            warnWhenUnsavedChanges: false,
            disableTelemetry: true,
          }}
        >
          <Routes>
            <Route
              element={
                <Authenticated
                  key="authenticated-routes"
                  fallback={<CatchAllNavigate to="/login" />}
                >
                  <ThemedLayoutV2
                    Title={Title}
                    Header={Header}
                    Sider={AppSider}
                    initialSiderCollapsed={
                      readStorage(SIDER_COLLAPSED_STORAGE_KEY) === "true"
                    }
                    onSiderCollapsed={(collapsed) =>
                      writeStorage(SIDER_COLLAPSED_STORAGE_KEY, String(collapsed))
                    }
                  >
                    <AppBreadcrumb />
                    <Suspense fallback={<RouteLoadingFallback />}>
                      <Outlet />
                    </Suspense>
                  </ThemedLayoutV2>
                </Authenticated>
              }
            >
              <Route index element={<DashboardRoute />} />
              {RESOURCE_ENTRIES.map((entry) => (
                <Route
                  key={entry.name}
                  path={entry.path}
                  element={<AdminResourceRoute entry={entry} />}
                />
              ))}
            </Route>

            <Route
              element={
                <Authenticated key="auth-pages" fallback={<Outlet />}>
                  <NavigateToResource resource="dashboard" />
                </Authenticated>
              }
            >
              <Route path="/login" element={<LoginPage />} />
            </Route>

            <Route
              element={
                <Authenticated
                  key="catch-all"
                  fallback={<CatchAllNavigate to="/login" />}
                >
                  <Outlet />
                </Authenticated>
              }
            >
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Refine>
      </AntdApp>
    </ConfigProvider>
  );
};

export function App() {
  const routerBase = import.meta.env.BASE_URL.replace(/\/+$/, "");
  return (
    <AppearanceProvider>
      <BrowserRouter basename={routerBase || undefined}>
        <AppContent />
      </BrowserRouter>
    </AppearanceProvider>
  );
}

export default App;
