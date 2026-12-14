import { Card, Col, Row, Segmented, Tag, Typography } from "antd";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { S } from "../i18n/fa";
import { useAppearance, type AppearancePreference, type ThemePreset } from "../theme/appearance";
import { THEME_PALETTES } from "../theme/vhouse";

const PRESET_CARDS: Array<{ key: ThemePreset; label: string; mode: "روشن" | "تیره" }> = [
  { key: "paper", label: "کاغذی (Paper)", mode: "روشن" },
  { key: "cloud", label: "ابری (Cloud)", mode: "روشن" },
  { key: "ocean", label: "اقیانوس (Ocean)", mode: "روشن" },
  { key: "sage", label: "مریم‌گلی (Sage)", mode: "روشن" },
  { key: "classic", label: "کلاسیک (Classic)", mode: "تیره" },
  { key: "graphite", label: "گرافیت (Graphite)", mode: "تیره" },
  { key: "midnight", label: "نیمه‌شب (Midnight)", mode: "تیره" },
  { key: "oled", label: "مشکی مطلق (OLED)", mode: "تیره" },
];

export const AppearancePage = () => {
  const { preference, resolvedTheme, setPreference } = useAppearance();

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.appearance}
        subtitle="انتخاب تم رنگی روشن، تیره یا هماهنگ با سیستم عامل"
      />

      <Card>
        <div style={{ marginBottom: 20 }}>
          <Typography.Text strong style={{ marginInlineEnd: 12 }}>
            حالت سریع:
          </Typography.Text>
          <Segmented
            value={preference === "system" ? "system" : resolvedTheme}
            onChange={(val) => setPreference(val as AppearancePreference)}
            options={[
              { label: "هماهنگ با سیستم", value: "system" },
              { label: "روشن پیش‌فرض", value: "paper" },
              { label: "تیره پیش‌فرض", value: "classic" },
            ]}
          />
        </div>

        <Row gutter={[14, 14]}>
          {PRESET_CARDS.map((item) => {
            const palette = THEME_PALETTES[item.key];
            const active = preference === item.key || (preference === "system" && resolvedTheme === item.key);
            return (
              <Col key={item.key} xs={24} sm={12} md={8} lg={6}>
                <button
                  type="button"
                  onClick={() => setPreference(item.key)}
                  style={{
                    width: "100%",
                    textAlign: "right",
                    padding: 16,
                    borderRadius: 16,
                    cursor: "pointer",
                    background: palette.surface,
                    color: palette.text,
                    border: active ? `2px solid ${palette.primary}` : `1px solid ${palette.border}`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                    <strong>{item.label}</strong>
                    <Tag>{item.mode}</Tag>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <span style={{ width: 24, height: 24, borderRadius: 8, background: palette.canvas, border: `1px solid ${palette.border}` }} />
                    <span style={{ width: 24, height: 24, borderRadius: 8, background: palette.primary }} />
                    <span style={{ width: 24, height: 24, borderRadius: 8, background: palette.secondary }} />
                  </div>
                </button>
              </Col>
            );
          })}
        </Row>
      </Card>
    </div>
  );
};
