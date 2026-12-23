// Preview only: compare the two versions. Goes away with the one that is not picked.
import { VERSIONS, type Version } from "./version.js";
import "./switcher.css";

const NAMES: Record<Version, string> = { sticker: "A: Peel and stick", travel: "B: New place" };

export function Switcher({ version, onChange }: { version: Version; onChange: (version: Version) => void }) {
  return (
    <fieldset className="switcher">
      <legend className="sr-only">Page version</legend>
      {VERSIONS.map((option) => (
        <label key={option}>
          <input
            type="radio"
            name="version"
            className="sr-only"
            checked={version === option}
            onChange={() => onChange(option)}
          />
          <span>{NAMES[option]}</span>
        </label>
      ))}
    </fieldset>
  );
}
