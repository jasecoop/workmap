import { ArrowUpRight, Download, Map as MapIcon, Upload } from "lucide-react";
import type { ReactNode } from "react";
import brain from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import { EntityLink } from "../references/EntityLink";
import { processIO, type IOSource } from "./process-io.mjs";
import { processHref } from "./process-navigation";
import { SubprocessIcon } from "./SubprocessIcon";

type Process = (typeof brain.processes)[number];

// Inputs and outputs, read from the map (Paper: "Workmap · maximise map
// space", ⑩). They aren't typed in here: change the map to change them.
export function ProcessIO({ process }: { process: Process }) {
  const io = processIO(process, brain.processes);
  const objectName = io?.object
    ? (brain.objects.find((o) => o.id === io.object)?.name ?? io.object)
    : null;
  const thing = (state: string | null) =>
    objectName && io?.object ? (
      <EntityLink
        kind="object"
        id={io.object}
        label={state ? `${objectName} · ${state}` : objectName}
      />
    ) : state ? (
      <span className="pd-io-state">{state}</span>
    ) : null;
  const starts = thing(io?.start ?? null);
  const ends = io?.ends.length
    ? io.ends.map((end) => <span key={end}>{thing(end)}</span>)
    : objectName
      ? [<span key="object">{thing(null)}</span>]
      : [];
  const empty =
    !io ||
    (!starts &&
      !ends.length &&
      !io.from.length &&
      !io.comesFrom.length &&
      !io.goesTo.length);
  return (
    <section className="pd-io" aria-labelledby="pd-io-title">
      <h2 id="pd-io-title">Inputs and outputs</h2>
      {empty ? (
        <p className="pd-io-empty">
          Give the map a trigger and an object that moves through its states,
          and this fills in.
        </p>
      ) : (
        <>
          <IORow
            icon={<Download aria-hidden="true" />}
            label="Starts with"
            main={
              <>
                {starts}
                {io.from.length > 0 && (
                  <>
                    <span className="pd-io-word">from</span>
                    {io.from.map((who) => (
                      <Source key={sourceKey(who)} who={who} />
                    ))}
                  </>
                )}
              </>
            }
            link="Comes from"
            processes={io.comesFrom}
          />
          <IORow
            icon={<Upload aria-hidden="true" />}
            label="Ends with"
            main={<>{ends}</>}
            link="Goes to"
            processes={io.goesTo}
          />
        </>
      )}
      <footer className="pd-io-footer">
        <span>
          Read from the map: who starts it and what they hand over, and the
          state it ends in. Change the map to change these.
        </span>
        <a href={`#/processes/${process.id}`}>
          Edit on the map
          <MapIcon aria-hidden="true" />
        </a>
      </footer>
    </section>
  );
}

const sourceKey = (who: IOSource) =>
  `${who.kind}:${"id" in who ? who.id : who.label}`;

function Source({ who }: { who: IOSource }) {
  if (who.kind === "name")
    return <EntityLink kind="person" label={who.label} />;
  return <EntityLink kind={who.kind} id={who.id} />;
}

function IORow({
  icon,
  label,
  main,
  link,
  processes,
}: {
  icon: ReactNode;
  label: string;
  main: ReactNode;
  link: string;
  processes: string[];
}) {
  return (
    <div className="pd-io-row">
      <span className="pd-io-icon">{icon}</span>
      <span className="pd-io-label">{label}</span>
      <div className="pd-io-main">{main}</div>
      {processes.length > 0 && (
        <div className="pd-io-link">
          <span className="pd-io-word">{link}</span>
          {processes.map((id) => (
            <ProcessTag key={id} id={id} />
          ))}
        </div>
      )}
    </div>
  );
}

// Another Workmap, as a tag that opens it.
function ProcessTag({ id }: { id: string }) {
  const title = brain.processes.find((p) => p.id === id)?.title ?? id;
  return (
    <a className="pd-process-tag" href={processHref(id)}>
      <span className="pd-process-tag-icon">
        <SubprocessIcon size={12} />
      </span>
      {referenceText(title)}
      <ArrowUpRight aria-hidden="true" />
    </a>
  );
}
