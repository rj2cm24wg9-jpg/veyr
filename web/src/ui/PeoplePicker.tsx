import { useEffect, useRef } from "react";
import { PEOPLE, type PersonId } from "../game/cast";
import { PERSON } from "./people-copy";

/** Who you are: the five people by name, and a few words on the one chosen. The arrow keys change person from anywhere but a text field. */
export function PeoplePicker({ who, choose }: { who: PersonId; choose: (id: PersonId) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = /^Arrow(Right|Down)$/.test(e.key) ? 1 : /^Arrow(Left|Up)$/.test(e.key) ? -1 : 0;
      // Alt and Left is the browser's Back
      if (!step || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName)) return;
      e.preventDefault();
      const at = (PEOPLE.indexOf(who) + step + PEOPLE.length) % PEOPLE.length;
      choose(PEOPLE[at]);
      if (list.current?.contains(document.activeElement)) (list.current.children[at] as HTMLElement).focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const chosen = PERSON[who];
  return (
    <>
      <div ref={list} className="vm-people" role="group" aria-label="Who you are">
        {PEOPLE.map((id) => {
          const p = PERSON[id];
          // the narrow layouts show the short name alone (styles.css)
          const [before, after] = p.name.split(p.short);
          return (
            <button key={id} className={id === who ? "on" : ""} data-pad-first={id === who || undefined} aria-pressed={id === who} aria-label={`${p.name}, ${p.role}`} onClick={() => choose(id)}>
              <b>
                <i>{before}</i>
                {p.short}
                <i>{after}</i>
              </b>
              <span>{p.role}</span>
            </button>
          );
        })}
      </div>
      <div className="vm-person" aria-live="polite" aria-atomic="true">
        <h3>
          {chosen.name} <span>{chosen.role}</span>
        </h3>
      </div>
      <p className="vm-tale">{chosen.line}</p>
    </>
  );
}
