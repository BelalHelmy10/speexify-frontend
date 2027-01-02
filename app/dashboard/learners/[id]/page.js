"use client";

import { useParams } from "next/navigation";
import CoachOnly from "@/components/placement/CoachOnly";
import TrainerLearner from "@/components/learner-profile/TrainerLearner";

export default function TrainerLearnerPage() {
  const id = Number(useParams()?.id);
  return <CoachOnly>{({ locale, user }) => <TrainerLearner key={`${user.id}-${id}`} id={id} locale={locale} />}</CoachOnly>;
}
