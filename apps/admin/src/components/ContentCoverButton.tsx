import { useState } from "react";
import { App, Button, Modal, Popconfirm, Space, Upload } from "antd";
import { PictureOutlined, UploadOutlined } from "@ant-design/icons";
import { extractErrorMessage } from "../i18n/fa";
import { API_URL, axiosInstance } from "../providers/axios";

interface CoverProps {
  kind: "tools" | "articles";
  id: string;
  hasCover: boolean;
  onChange: () => void;
}

export function ContentCoverButton({ kind, id, hasCover, onChange }: CoverProps) {
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const path = `/admin/${kind}/${encodeURIComponent(id)}/cover`;

  async function save(file: File) {
    if (file.size > 512 * 1024) {
      message.error("حجم عکس باید حداکثر ۵۱۲ کیلوبایت باشد.");
      return;
    }
    setBusy(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await axiosInstance.put(path, { data });
      setVersion((previous) => previous + 1);
      onChange();
      message.success("عکس کاور ذخیره شد.");
    } catch (error) {
      message.error(extractErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await axiosInstance.delete(path);
      onChange();
      message.success("عکس کاور حذف شد.");
    } catch (error) {
      message.error(extractErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="small" icon={<PictureOutlined />} onClick={() => setOpen(true)}>کاور</Button>
      <Modal title="عکس کاور" open={open} footer={null} onCancel={() => setOpen(false)}>
        {hasCover && open && (
          <img
            alt="پیش‌نمایش کاور"
            src={`${API_URL.replace(/\/$/, "")}${path}?v=${version}`}
            style={{ display: "block", maxWidth: "100%", maxHeight: 280, marginBlockEnd: 16 }}
          />
        )}
        <Space wrap>
          <Upload
            accept="image/jpeg,image/webp"
            showUploadList={false}
            disabled={busy}
            beforeUpload={(file) => { void save(file); return false; }}
          >
            <Button icon={<UploadOutlined />} loading={busy}>{hasCover ? "تعویض عکس" : "انتخاب عکس"}</Button>
          </Upload>
          {hasCover && (
            <Popconfirm title="عکس کاور حذف شود؟" onConfirm={remove}>
              <Button danger disabled={busy}>حذف عکس</Button>
            </Popconfirm>
          )}
        </Space>
        <p>تصویر JPEG یا WebP تا ۵۱۲ کیلوبایت. برای ارسال همراه پیام، عکس را پیش از تأیید ابزار یا انتشار مطلب ذخیره کنید.</p>
      </Modal>
    </>
  );
}
