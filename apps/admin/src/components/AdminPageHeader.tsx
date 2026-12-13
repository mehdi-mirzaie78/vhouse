import type { ReactNode } from "react";

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  extra?: ReactNode;
}

export const AdminPageHeader = ({ title, subtitle, extra }: AdminPageHeaderProps) => (
  <div className="vh-page-header">
    <div>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {extra && <div>{extra}</div>}
  </div>
);
