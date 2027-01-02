import { createRoot } from "react-dom/client";
import FeedbackSpace from "../../../components/feedback/FeedbackSpace.jsx";

// Renders /dashboard/feedback, or one session's page when params.sessionId is set.
document.documentElement.lang = window.feedbackTest.pathname.startsWith("/ar") ? "ar" : "en";
document.documentElement.dir = document.documentElement.lang === "ar" ? "rtl" : "ltr";
createRoot(document.getElementById("root")).render(<FeedbackSpace />);
