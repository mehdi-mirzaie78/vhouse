import { Button, Result } from "antd";
import { Link } from "react-router";
import { S } from "../i18n/fa";

export const NotFoundPage = () => (
  <Result
    status="404"
    title="۴۰۴"
    subTitle="صفحه مورد نظر در پنل مدیریت پیدا نشد."
    extra={
      <Link to="/">
        <Button type="primary">{S.nav.dashboard}</Button>
      </Link>
    }
  />
);
