import { Link } from "react-router";
import { S } from "../i18n/fa";

export const Title = ({ collapsed }: { collapsed: boolean }) => (
  <Link
    to="/"
    style={{
      display: "flex",
      alignItems: "center",
      gap: 10,
      textDecoration: "none",
      color: "inherit",
      minWidth: 0,
    }}
  >
    <span
      style={{
        width: 34,
        height: 34,
        borderRadius: 10,
        background: "linear-gradient(135deg, #FC7C1A 0%, #E05A00 100%)",
        color: "#FFFFFF",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 900,
        fontSize: 16,
        flexShrink: 0,
        boxShadow: "0 4px 12px rgba(252, 124, 26, 0.28)",
      }}
    >
      V
    </span>
    {!collapsed && (
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.25 }}>
        <strong style={{ fontSize: 15, fontWeight: 800, whiteSpace: "nowrap" }}>
          {S.app.name}
        </strong>
        <small style={{ fontSize: 11, color: "var(--vh-ink-muted)", whiteSpace: "nowrap" }}>
          پنل مدیریت
        </small>
      </span>
    )}
  </Link>
);
