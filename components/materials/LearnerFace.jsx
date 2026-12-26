const FACES = [
  ["#cfe9e5", "#0b4f4a"],
  ["#fbe6bb", "#5c3d00"],
  ["#d9e2ee", "#1a3a5c"],
  ["#f3d9e4", "#6b2445"],
  ["#ffd9cb", "#7a2a10"],
  ["#e2f0d5", "#2f4d16"],
];

// Learners have no photo yet, so a letter on their own colour stands in.
export default function LearnerFace({ name, id }) {
  const seed = Number(id) || String(id || name || "").length;
  const [background, color] = FACES[Math.abs(seed) % FACES.length];
  return (
    <span className="mt-face" style={{ background, color }} aria-hidden="true">
      {(Array.from(String(name || "").trim())[0] || "?").toUpperCase()}
    </span>
  );
}
