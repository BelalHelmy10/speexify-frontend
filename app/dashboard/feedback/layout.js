import FeedbackSpace from "@/components/feedback/FeedbackSpace";
import "@/styles/feedback-space.scss";

// The space lives in the layout, so moving between sessions keeps the list,
// the scroll position and everything already loaded.
export default function FeedbackLayout({ children }) {
  return (
    <>
      <FeedbackSpace />
      {children}
    </>
  );
}
