import { getTranslator } from "../lib/locale-server";
import Link from "../components/ui/locale-link";

export default async function NotFound() {
  const t = await getTranslator();
  return (
    <div className="shell" style={{ paddingBlock: 80 }}>
      <h1>{t("Page not found.")}</h1>
      <Link className="button primary" href="/">{t("Back to home")}</Link>
    </div>
  );
}
