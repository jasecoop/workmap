import { useState } from "react";
import { ChoiceSelect } from "@/components/choice-select";
import { ArrowRight, Bot, BookOpen, Copy, Plus, Workflow } from "lucide-react";
import brain, { companyName, companyId, scopedKey } from "@/lib/brain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { ReferenceText } from "../references/ReferenceText";
import type { AgentProfile } from "./agent-types";
import {
  BlocksHeader,
  BlocksToolbar,
  DepartmentTag,
} from "../catalogue/Blocks";
import {
  ResourceList,
  usedFirst,
  type ResourceRow,
} from "../directory/ResourceList";
import { agentUses } from "../directory/directory-data";
import "../processes/processes.css";
import "./agents.css";
const statuses = { active: "Available", draft: "Draft", archived: "Archived" };
const initialInstructions = `## Inputs\nWhich task inputs, processes and evidence does this role need?\n\n## Process\nDescribe when to use this role and how it performs the task. Keep progress in the existing work item.\n\n## Outputs\nWhat should this role produce?\n\n## Check\nHow should the result be checked, and what should be handed back?`;
function Instructions({ body }: { body: string }) {
  return (
    <div className="agent-instructions">
      {body
        .split(/\n\s*\n/)
        .filter((block) => !block.startsWith("# "))
        .map((block, index) =>
          /^## /.test(block) ? (
            <h3 key={index}>{block.replace(/^## /, "")}</h3>
          ) : (
            <p key={index}>
              <ReferenceText text={block} />
            </p>
          ),
        )}
    </div>
  );
}
function AgentForm({
  profile,
  close,
}: {
  profile?: AgentProfile;
  close: () => void;
}) {
  const storageKey = scopedKey(`agent-form:${profile?.id ?? "new"}`);
  const [fields, setFields] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      if (saved?.revision && saved?.fields)
        return saved.fields as {
          title: string;
          summary: string;
          body: string;
          group: string;
          owner: string;
          status: AgentProfile["status"];
          processes: string[];
          tools: string[];
        };
    } catch {
      /* Start from the canonical profile. */
    }
    return {
      title: profile?.title ?? "",
      summary: profile?.summary ?? "",
      body: profile?.body ?? initialInstructions,
      group: profile?.group ?? "",
      owner: profile?.owner ?? "",
      status: profile?.status ?? "draft",
      processes: profile?.processes ?? [],
      tools: profile?.tools ?? [],
    };
  });
  const [revision] = useState(() => {
    try {
      return (
        JSON.parse(sessionStorage.getItem(storageKey) ?? "null")?.revision ??
        brain.revision
      );
    } catch {
      return brain.revision;
    }
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const update = (patch: Partial<typeof fields>) => {
    const next = { ...fields, ...patch };
    setFields(next);
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ fields: next, revision }),
      );
    } catch {
      /* In-memory draft remains editable. */
    }
  };
  const toggle = (key: "processes" | "tools", id: string) =>
    update({
      [key]: fields[key].includes(id)
        ? fields[key].filter((value) => value !== id)
        : [...fields[key], id],
    });
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent className="agent-sheet">
        <SheetHeader>
          <SheetTitle>{profile ? "Edit agent" : "Create agent"}</SheetTitle>
          <SheetDescription>
            A reusable role with instructions. Creating it does not start a
            running service.
          </SheetDescription>
        </SheetHeader>
        <form
          className="agent-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setSaving(true);
            setError("");
            const slug = fields.title
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "")
              .slice(0, 60);
            const id =
              profile?.id ??
              `agent.${slug || "custom"}-${crypto.randomUUID().slice(0, 8)}`;
            try {
              const response = await fetch("/api/brain/save", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  company: companyId,
                  revision,
                  kind: "agent",
                  mode: profile ? "edit" : "create",
                  id,
                  fields: {
                    ...fields,
                    group: fields.group || null,
                    owner: fields.owner || null,
                  },
                }),
              });
              const result = await response.json();
              if (!response.ok)
                throw new Error(result.error || "Could not save agent.");
              sessionStorage.removeItem(storageKey);
              window.location.hash = `/processes/agents?agent=${encodeURIComponent(id)}`;
              window.location.reload();
            } catch (error) {
              setError(
                error instanceof Error
                  ? error.message
                  : "Could not save agent.",
              );
              setSaving(false);
            }
          }}
        >
          <label>
            Name
            <Input
              required
              maxLength={120}
              value={fields.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder="e.g. Brief reviewer"
            />
          </label>
          <label>
            Purpose
            <textarea
              required
              maxLength={2000}
              value={fields.summary}
              onChange={(e) => update({ summary: e.target.value })}
              placeholder="What is this agent responsible for?"
            />
          </label>
          <div className="agent-form-pair">
            <label>
              Department
              <ChoiceSelect
                label="Department"
                value={fields.group}
                onChange={(group) => update({ group })}
                options={[
                  { value: "", label: "Company-wide" },
                  ...brain.groups.map((group) => ({
                    value: group.id,
                    label: group.name,
                  })),
                ]}
              />
            </label>
            <label>
              Status
              <ChoiceSelect
                label="Status"
                value={fields.status}
                onChange={(status) =>
                  update({ status: status as AgentProfile["status"] })
                }
                options={Object.entries(statuses).map(([value, name]) => ({
                  value,
                  label: name,
                }))}
              />
            </label>
          </div>
          <label>
            Responsible owner{" "}
            <span>
              {fields.status === "active"
                ? "Required for an available agent"
                : "Optional"}
            </span>
            <Input
              required={fields.status === "active"}
              value={fields.owner}
              onChange={(e) => update({ owner: e.target.value })}
              placeholder="Person or team responsible"
            />
          </label>
          <label>
            Instructions
            <textarea
              className="agent-instructions-input"
              required
              value={fields.body}
              onChange={(e) => update({ body: e.target.value })}
            />
          </label>
          <details className="agent-reference-options">
            <summary>Processes and tools</summary>
            <p>
              References give context; they do not grant access or execute a
              tool.
            </p>
            <fieldset>
              <legend>Processes</legend>
              {brain.processes
                .filter((p) => p.process_role !== "company-root")
                .map((p) => (
                  <label key={p.id}>
                    <input
                      type="checkbox"
                      checked={fields.processes.includes(p.id)}
                      onChange={() => toggle("processes", p.id)}
                    />
                    <ReferenceText text={p.title} links={false} />
                  </label>
                ))}
            </fieldset>
            <fieldset>
              <legend>Tools</legend>
              {brain.tools.map((tool) => (
                <label key={tool.id}>
                  <input
                    type="checkbox"
                    checked={fields.tools.includes(tool.id)}
                    onChange={() => toggle("tools", tool.id)}
                  />
                  {tool.title}
                </label>
              ))}
            </fieldset>
          </details>
          {error && (
            <div role="alert" className="agent-form-error">
              <p>{error}</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  sessionStorage.removeItem(storageKey);
                  window.location.reload();
                }}
              >
                Reload latest (discard draft)
              </Button>
            </div>
          )}
          <div className="agent-form-footer">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                sessionStorage.removeItem(storageKey);
                close();
              }}
            >
              Discard
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
export function Agents({ agentId }: { agentId: string | null }) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [editing, setEditing] = useState<AgentProfile | "new" | null>(null);
  const [showStart, setShowStart] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const profiles = brain.agents ?? [];
  const selected = profiles.find((p) => p.id === agentId);
  const visible = profiles
    .filter(
      (p) =>
        (!department || p.group === department) &&
        `${p.title} ${p.summary}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(a.status === "archived") - Number(b.status === "archived") ||
        Number(b.role === "coordinator") - Number(a.role === "coordinator") ||
        a.title.localeCompare(b.title),
    );
  const rows: ResourceRow[] = usedFirst(
    visible.map((profile) => ({
      id: profile.id,
      href: `#/processes/agents?agent=${encodeURIComponent(profile.id)}`,
      tile: profile.role === "coordinator" ? <Workflow /> : <Bot />,
      tone: "automation" as const,
      title: (
        <>
          {profile.title}
          {profile.role === "coordinator" && profile.status === "active" && (
            <span className="blocks-start-here">Start here</span>
          )}
        </>
      ),
      meta: (
        <>
          {profile.status === "active" ? (
            <b>Active</b>
          ) : (
            statuses[profile.status]
          )}
          {profile.summary && ` · ${profile.summary}`}
        </>
      ),
      uses: agentUses(profile.id, profile.processes),
      extra: <DepartmentTag id={profile.group} />,
      off: profile.status === "archived",
    })),
  );
  const hasCoordinator = profiles.some(
    (p) => p.role === "coordinator" && p.status === "active",
  );
  const prompt = `Open the ${companyName} company workspace and read ${hasCoordinator ? "BUSINESS.md, then follow the Work Coordinator" : "AGENTS.md"}. Record or resume my task, read any matching process and keep the brief, outputs and review in its work item.`;
  return (
    <section className="blocks-page agents-page" aria-label="Agents">
      <BlocksHeader
        title="Agents"
        count={profiles.length}
        description="Roles that do steps of your workflows for you."
      >
        <Button
          variant="ghost"
          aria-expanded={showStart}
          aria-controls="agents-start"
          onClick={() => setShowStart(!showStart)}
        >
          <BookOpen data-icon="inline-start" /> How to start
        </Button>
        <Button onClick={() => setEditing("new")}>
          <Plus data-icon="inline-start" />
          New agent
        </Button>
      </BlocksHeader>
      {showStart && (
        <section className="agents-start" id="agents-start">
          <h2>How to start</h2>
          <p>
            {hasCoordinator
              ? "Start with the Work Coordinator. It connects each prompt to a work item and the right business process. Paste this into an AI tool that can read this company’s files:"
              : "Paste this into an AI tool that can read this company’s files:"}
          </p>
          <blockquote>{prompt}</blockquote>
          <div className="agents-start-actions">
            <Button
              variant="outline"
              size="sm"
              onClick={async (event) => {
                const button = event.currentTarget;
                try {
                  await navigator.clipboard.writeText(prompt);
                  setCopyState("copied");
                } catch {
                  const field = document.createElement("textarea");
                  field.value = prompt;
                  field.style.position = "fixed";
                  field.style.opacity = "0";
                  button.parentElement?.appendChild(field);
                  try {
                    field.select();
                    setCopyState(
                      document.execCommand("copy") ? "copied" : "failed",
                    );
                  } catch {
                    setCopyState("failed");
                  } finally {
                    field.remove();
                    button.focus();
                  }
                }
              }}
            >
              <Copy data-icon="inline-start" />
              {copyState === "copied" ? "Copied" : "Copy starting prompt"}
            </Button>
            <a href="#/activity">
              View activity <ArrowRight size={14} aria-hidden="true" />
            </a>
          </div>
          {copyState === "failed" && (
            <p role="status">
              Copy unavailable. Select and copy the prompt above.
            </p>
          )}
          <p className="agents-start-note">
            Workspace instructions guide routing; prompts are not intercepted
            automatically.
          </p>
        </section>
      )}
      <BlocksToolbar
        label="Find an agent"
        query={query}
        onQuery={setQuery}
        department={department}
        onDepartment={setDepartment}
      />
      {visible.length ? (
        <ResourceList
          label="Agents"
          columns={["Agent", "Does steps in", "Department"]}
          rows={rows}
          addLabel={query || department ? undefined : "Add an agent"}
          onAdd={() => setEditing("new")}
        />
      ) : (
        <div className="blocks-empty">
          <strong>
            {profiles.length ? "No agents match" : "No agents yet"}
          </strong>
          {profiles.length
            ? "Try a different search or department."
            : "Give a role a purpose and instructions, then pick the steps it does."}
          <br />
          <button
            type="button"
            onClick={() =>
              profiles.length
                ? (setQuery(""), setDepartment(""))
                : setEditing("new")
            }
          >
            {profiles.length ? "Clear filters" : "Add your first agent"}
          </button>
        </div>
      )}
      <Sheet
        open={!!agentId && !editing}
        onOpenChange={(open) => {
          if (!open) window.location.hash = "/processes/agents";
        }}
      >
        <SheetContent className="agent-sheet">
          <SheetHeader>
            <p className="definition-eyebrow">
              {selected?.role === "coordinator"
                ? "Work routing"
                : "Agent profile"}{" "}
              · {selected ? statuses[selected.status] : "Not found"}
            </p>
            <SheetTitle>{selected?.title ?? "Agent unavailable"}</SheetTitle>
            <SheetDescription>
              {selected?.summary ??
                "This profile is not in the selected company."}
            </SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="agent-detail">
              <div className="agent-detail-meta">
                <span>
                  {brain.groups.find((g) => g.id === selected.group)?.name ??
                    "Company-wide"}
                </span>
                <span>
                  {selected.origin === "system"
                    ? "System-created"
                    : "User-created"}
                </span>
                {selected.owner && <span>Owner: {selected.owner}</span>}
                <Button variant="outline" onClick={() => setEditing(selected)}>
                  Edit agent
                </Button>
              </div>
              <Instructions body={selected.body} />
              {!!selected.processes.length && (
                <section>
                  <h3>Referenced processes</h3>
                  {selected.processes.map((id) => (
                    <a
                      className="agent-related-link"
                      key={id}
                      href={`#/processes/${id}`}
                    >
                      <ReferenceText
                        text={
                          brain.processes.find((p) => p.id === id)?.title ?? id
                        }
                        links={false}
                      />
                      <ArrowRight size={14} />
                    </a>
                  ))}
                </section>
              )}
              {!!selected.tools.length && (
                <section>
                  <h3>Referenced tools</h3>
                  {selected.tools.map((id) => (
                    <a
                      className="agent-related-link"
                      key={id}
                      href={`#/tools/${id}`}
                    >
                      {brain.tools.find((t) => t.id === id)?.title ?? id}
                      <ArrowRight size={14} />
                    </a>
                  ))}
                </section>
              )}
              <details>
                <summary>Source</summary>
                <p>{selected.source}</p>
                <p>
                  Give this file to your AI tool to follow. Creating or editing
                  the profile does not launch an agent.
                </p>
              </details>
            </div>
          )}
        </SheetContent>
      </Sheet>
      {editing && (
        <AgentForm
          key={editing === "new" ? "new" : editing.id}
          profile={editing === "new" ? undefined : editing}
          close={() => setEditing(null)}
        />
      )}
    </section>
  );
}
