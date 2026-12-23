import { CollectionPage, collectionMetadata } from "../../../components/feature/collection";

export const generateMetadata = () => collectionMetadata("/launches/weekly");
export default function Weekly() { return <CollectionPage path="/launches/weekly" />; }
