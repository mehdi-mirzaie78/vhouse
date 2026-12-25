import { useCallback, useEffect, useRef, useState } from "react";
import { App, Button, Card, Space, Table, Tag, Tooltip } from "antd";
import { CloudDownloadOutlined, ReloadOutlined } from "@ant-design/icons";
import { extractErrorMessage, S } from "../i18n/fa";
import { axiosInstance } from "../providers/axios";

interface DirectorySource {
  id: string;
  name: string;
  homepage: string;
  license: string;
  provides: string;
  intervalMinutes: number;
  records: number;
  lastSuccessAt: string | null;
  latest: { status: string; startedAt: string; created: number; updated: number; error: string | null; warnings: string[] } | null;
}

const provides: Record<string, string> = {
  bestofai: "ابزارها، مدل‌ها، شرکت‌ها، سخت‌افزار، مهارت‌ها و رتبه‌بندی ماهانه",
  openrouter: "قیمت لحظه‌ای API و پنجرهٔ متن مدل‌ها",
  huggingface: "مدل‌های باز داغ",
  news: "تیتر خبرها",
};
const statuses: Record<string, { label: string; color: string }> = {
  completed: { label: "به‌روز شد", color: "green" },
  unchanged: { label: "بدون تغییر", color: "green" },
  running: { label: "در حال اجرا", color: "processing" },
  failed: { label: "ناموفق", color: "red" },
};
const time = new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tehran" });
const every = (minutes: number) => minutes % 60 ? `هر ${minutes.toLocaleString("fa-IR")} دقیقه` : `هر ${(minutes / 60).toLocaleString("fa-IR")} ساعت`;

export const DirectorySourcesCard = ({ canSync }: { canSync: boolean }) => {
  const { message } = App.useApp();
  const [sources, setSources] = useState<DirectorySource[]>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const polls = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axiosInstance.get<{ sources: DirectorySource[] }>("/admin/directory");
      setSources(data.sources);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // After a manual start, or while a source runs, refresh for up to two minutes.
  useEffect(() => {
    const active = sources?.some((source) => source.latest?.status === "running");
    if (!active && polls.current <= 0) return;
    if (active && polls.current <= 0) polls.current = 40;
    const timer = window.setTimeout(() => {
      polls.current -= 1;
      void load();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [sources, load]);

  const start = async (source?: string) => {
    try {
      await axiosInstance.post("/admin/directory/sync", source ? { source } : {});
      message.success("همگام‌سازی در پس‌زمینه شروع شد.");
      polls.current = 4;
      window.setTimeout(() => void load(), 800);
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  return (
    <Card
      style={{ marginBottom: 16 }}
      title="منابع فهرست هوش مصنوعی"
      extra={
        <Space size="small">
          <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={() => void load()}>{S.common.refresh}</Button>
          {canSync && <Button size="small" type="primary" icon={<CloudDownloadOutlined />} onClick={() => void start()}>همگام‌سازی همه</Button>}
        </Space>
      }
    >
      <p style={{ marginTop: 0, color: "var(--vh-ink-muted)" }}>این منابع خودکار به‌روز می‌شوند؛ دکمه‌ها فقط برای اجرای زودتر هستند.</p>
      {failed && !sources ? <span>وضعیت منابع در دسترس نیست.</span> : (
        <Table<DirectorySource>
          size="small"
          rowKey="id"
          loading={!sources}
          dataSource={sources ?? []}
          pagination={false}
          scroll={{ x: 760 }}
          columns={[
            {
              title: "منبع",
              render: (_, row) => (
                <div>
                  <a href={row.homepage} target="_blank" rel="noopener noreferrer"><strong>{row.name}</strong></a>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }}>{provides[row.id] ?? row.provides}</div>
                </div>
              ),
            },
            { title: "رکورد", width: 90, render: (_, row) => row.records.toLocaleString("fa-IR") },
            { title: "بازه", width: 110, render: (_, row) => every(row.intervalMinutes) },
            {
              title: "آخرین اجرا",
              width: 220,
              render: (_, row) => {
                if (!row.latest) return "هنوز اجرا نشده";
                const status = statuses[row.latest.status];
                const details = [row.latest.error, ...row.latest.warnings].filter(Boolean).join(" · ");
                return (
                  <div>
                    <Tooltip title={details ? <span dir="ltr">{details}</span> : undefined}>
                      <Tag color={status?.color}>{status?.label ?? row.latest.status}{details && row.latest.status !== "failed" ? " با هشدار" : ""}</Tag>
                    </Tooltip>
                    <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }}>{time.format(new Date(row.latest.startedAt))}</div>
                  </div>
                );
              },
            },
            {
              title: "تغییرات",
              width: 150,
              render: (_, row) => row.latest ? `${row.latest.created.toLocaleString("fa-IR")} جدید، ${row.latest.updated.toLocaleString("fa-IR")} به‌روز` : "—",
            },
            ...(canSync ? [{
              title: "",
              width: 110,
              render: (_: unknown, row: DirectorySource) => (
                <Button size="small" disabled={row.latest?.status === "running"} onClick={() => void start(row.id)}>همگام‌سازی</Button>
              ),
            }] : []),
          ]}
        />
      )}
    </Card>
  );
};
