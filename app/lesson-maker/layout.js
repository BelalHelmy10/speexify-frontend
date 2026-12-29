import { noIndexMetadata } from "../seo";

export const metadata = noIndexMetadata("Lesson maker", "/lesson-maker", "en");

export default function LessonMakerLayout({ children }) {
  return children;
}
