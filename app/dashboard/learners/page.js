"use client";

import CoachOnly from "@/components/placement/CoachOnly";
import TrainerLearners from "@/components/learner-profile/TrainerLearners";

export default function TrainerLearnersPage() {
  return <CoachOnly>{({ locale, user }) => <TrainerLearners key={user.id} locale={locale} />}</CoachOnly>;
}
