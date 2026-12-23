import { SavedProjects } from "../../components/feature/project-actions";
import { FeedPage } from "../../components/hub/hub";
export const metadata = { title: "Saved" };
export default function Page() { return <><SavedProjects /><FeedPage mode="saved"/></>; }
