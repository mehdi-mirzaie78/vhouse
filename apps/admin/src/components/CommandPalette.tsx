import { useMemo, useState } from "react";
import { useGetIdentity } from "@refinedev/core";
import { Input, Modal, Tag, Typography } from "antd";
import { DashboardOutlined, SearchOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router";
import { S } from "../i18n/fa";
import { filterAccessibleResources, type AdminIdentity } from "../lib/adminAccess";
import { DOMAIN_PRESENTATION, RESOURCE_ENTRIES } from "../resources";

export const CommandPalette = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { data: identity } = useGetIdentity<AdminIdentity>();

  const accessible = useMemo(
    () => filterAccessibleResources(RESOURCE_ENTRIES, identity),
    [identity],
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = [
      {
        name: "dashboard",
        path: "/",
        label: S.nav.dashboard,
        domainLabel: S.app.adminCenter,
        icon: <DashboardOutlined />,
      },
      ...accessible.map((entry) => ({
        name: entry.name,
        path: entry.path,
        label: entry.label,
        domainLabel: DOMAIN_PRESENTATION[entry.domain].label,
        icon: entry.icon,
      })),
    ];
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.domainLabel.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q),
    );
  }, [accessible, query]);

  const go = (path: string) => {
    navigate(path);
    setQuery("");
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title={S.nav.commandOpen}
      width={540}
      destroyOnClose
    >
      <Input
        autoFocus
        allowClear
        prefix={<SearchOutlined />}
        placeholder={S.nav.searchNav}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onPressEnter={() => {
          if (items[0]) go(items[0].path);
        }}
        style={{ marginBottom: 12 }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 360, overflowY: "auto" }}>
        {items.length === 0 ? (
          <Typography.Text type="secondary" style={{ padding: 12, textAlign: "center" }}>
            {S.common.noData}
          </Typography.Text>
        ) : (
          items.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => go(item.path)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid var(--vh-border)",
                background: "var(--vh-surface)",
                color: "var(--vh-ink)",
                cursor: "pointer",
                textAlign: "right",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {item.icon}
                <strong>{item.label}</strong>
              </span>
              <Tag>{item.domainLabel}</Tag>
            </button>
          ))
        )}
      </div>
    </Modal>
  );
};
