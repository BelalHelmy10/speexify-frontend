import { getDictionary } from "./i18n";
import CoachPicker from "@/components/home/CoachPicker";
import { Doors, Versus } from "@/components/home/Closing";
import HowItWorks from "@/components/home/HowItWorks";
import PackDots from "@/components/home/PackDots";
import Rooms from "@/components/home/Rooms";
import SessionWindow from "@/components/home/SessionWindow";
import Unmute from "@/components/home/Unmute";
import VoiceHero from "@/components/home/VoiceHero";
import WhyCards from "@/components/home/WhyCards";
import { Questions } from "@/components/site/Sections";

// The closing "Your turn" section comes from the footer, like on every page.
export default function HomePageContent({ locale = "en" }) {
  const dict = getDictionary(locale, "home");
  const shared = { dict, locale };
  return (
    <div className="dx hm">
      <VoiceHero {...shared} />
      <Unmute dict={dict} />
      <SessionWindow dict={dict} coach={[...dict.coaches[0].slice(0, 2), "/images/coaches/billy.jpg"]} />
      <WhyCards dict={dict} />
      <Rooms {...shared} />
      <HowItWorks dict={dict} />
      <CoachPicker dict={dict} />
      <PackDots {...shared} />
      <Versus dict={dict} />
      <Doors {...shared} />
      <Questions title={dict.faq_title} items={dict.faq} />
    </div>
  );
}
