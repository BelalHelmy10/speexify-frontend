import { t } from "@/app/i18n";
import WordPicker from "@/components/site/WordPicker";

const FACES = ["billy", "zee", "lina"];

export default function CoachPicker({ dict }) {
  return (
    <section className="hm-coaches dx-sand dx-pad">
      <WordPicker
        title={t(dict, "coaches_title")}
        body={t(dict, "coaches_body")}
        group={t(dict, "coaches_group")}
        items={t(dict, "coaches").map(([title, label, text], i) => ({ title, label, text, src: `/images/coaches/${FACES[i]}.jpg` }))}
      />
    </section>
  );
}
