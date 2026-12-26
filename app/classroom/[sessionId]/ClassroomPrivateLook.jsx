"use client";

import { memo, useCallback, useMemo } from "react";
import PrepShell from "@/app/resources/prep/PrepShell";
import { getViewerInfo } from "./classroomHelpers";

// Not connected to anything: what happens in here is never sent.
const PRIVATE_CHANNEL = {
  ready: true,
  status: "ready",
  send: () => {},
  subscribe: () => () => {},
  isLinkQuiet: () => false,
  getLinkHeardAt: () => Date.now(),
};

/**
 * "Look first": the same viewer the lesson uses, for the teacher's eyes only.
 * It gets no session and a channel that leads nowhere, so turning a page here
 * can't move the learner's page and nothing is saved to the lesson.
 */
function ClassroomPrivateLook({ resource, locale, pageRef }) {
  const viewer = useMemo(() => getViewerInfo(resource), [resource]);
  const rememberPage = useCallback((change) => {
    if (change?.pdfScroll) pageRef.current = change.pdfScroll;
  }, [pageRef]);

  return (
    <PrepShell
      resource={resource}
      viewer={viewer}
      isActive
      isTeacher
      readOnly
      hideSidebar
      hideBreadcrumbs
      sessionId={null}
      locale={locale}
      classroomChannel={PRIVATE_CHANNEL}
      onClassroomStateChange={rememberPage}
    />
  );
}

export default memo(ClassroomPrivateLook);
