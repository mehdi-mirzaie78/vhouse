import { Breadcrumb } from "antd";
import { HomeOutlined } from "@ant-design/icons";
import { Link, useLocation } from "react-router";
import { S } from "../i18n/fa";
import { DOMAIN_PRESENTATION, RESOURCE_ENTRIES } from "../resources";

export const AppBreadcrumb = () => {
  const { pathname } = useLocation();
  if (pathname === "/") return null;

  const entry = RESOURCE_ENTRIES.find(
    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
  );

  const items = [
    {
      title: (
        <Link to="/">
          <HomeOutlined /> {S.nav.dashboard}
        </Link>
      ),
    },
  ];

  if (entry) {
    items.push({
      title: <span>{DOMAIN_PRESENTATION[entry.domain].label}</span>,
    });
    items.push({
      title: <span>{entry.label}</span>,
    });
  }

  return <Breadcrumb style={{ marginBottom: 14 }} items={items} />;
};
