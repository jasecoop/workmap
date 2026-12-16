# Workmap glossary — one meaning for each term

A Workmap folder describes a piece of work and the instructions for doing it: usually a business, but equally a team, a project, an agent or a skill. Business practice is the model to follow: clear outcomes, owners, inputs and checks. Workmap shows those Markdown files as a map that people can read and check. The interface is optional; generated views are replaceable, while authored files are the source of truth.

| Term | Meaning | Example and boundary |
|---|---|---|
| Workspace | The scope for one context's definitions, people, tools and work: a business, a project, a team. | Each workspace has a separate catalog. Never assume matching names imply shared IDs. Older files and code call it a company. |
| Ontology | The shared vocabulary of the things work deals with: entities, their properties and relationships, the permitted changes, and who is responsible. | It provides meaning; a process provides the sequence in which that meaning is used. |
| Object type | A definition of a kind of thing the work deals with. The interface shortens this to “object”. | Content brief describes what a brief is. One particular campaign's brief is an instance, not another object type. |
| Object instance | One real entity of an object type with an identity and actual values. | Brief CB-42. A definition card or illustrative fixture is not proof that this instance exists. |
| Property | A typed attribute of an object, local to that object or bound to a shared property definition. | Brief status, Due date. Reuse a shared property only when the semantics and constraints match. |
| State property | The text or enum property used to represent a lifecycle dimension. | Brief status has requested, preparing and ready values. Different dimensions, such as payment and delivery, need distinct bindings. |
| Link type | A defined relationship between object types, with direction and cardinality. | A Campaign has Briefs. It describes a relationship, not the order of work. |
| Action | A defined operation on objects, including inputs, preconditions and effects. | Begin preparing Brief changes Brief status. Mentioning Brief in an action title is a reference, not an executable effect. |
| Process | Reusable instructions and a graph describing how work moves towards an outcome. | Content brief creation. A process can cross areas and contain or reference other processes. |
| Workflow | A conversational synonym for a process or connected flow of processes. | Workmap uses “process” in the interface and storage to avoid maintaining two competing hierarchies. |
| State | A named condition of an object within a process container. | Brief ready. Initial and terminal flags describe the model; they do not modify real records. |
| Transition | A possible movement from one state to another, normally described by an action. | Requested → Preparing. Each currently supported transition has one optional input and output state. |
| Trigger / Start | What makes a process eligible to begin. | A manual request, parent invocation, schedule, property change, another process's completion/handoff, or an external event. This is distinct from the execution mode of an individual action. |
| Automation | An action intended to occur automatically. | Notify a reviewer when the brief is ready. A drawn automation is a definition until a runtime and permissions are connected. |
| Subprocess | A smaller process inside a larger one. | A local container is stored in its parent's file; a shared reusable process is referenced by stable ID and keeps its own file. |
| Handoff | A process connection that passes responsibility or an output to another process. | Approved brief passes to content production. It is not an ontology link or proof of completion. |
| Information / Feedback | Process connections for supplying context or returning findings. | Reporting informs next month's campaign. Neither connection automatically starts another process. |
| Area | The responsibility grouping shown in the interface: a department in a business, a team or a stage elsewhere. | Marketing, Sales; Discovery, Build. Storage keeps the `group` IDs and fields (and the `departments/` folder). A responsible area does not exclude contributors elsewhere. |
| Person / Tool | A human responsibility record or a resource used by the work. | A tool reference describes usage; it grants no credentials or access. |
| Agent profile | Reusable instructions assigning a responsibility to AI. | Process Mapper. Available means the instructions may be selected, not that an autonomous service is running. |
| Draft process | A candidate reusable definition based on observed work or an owner's explanation. | It stays `status: draft` until the owner reviews it. It is not automatically an established process. |
| Check | `npx workmap check .`: proof that the files are structurally valid. | It does not prove that the process succeeds in practice. |

## Definitions, evidence and authority
A description of what should happen, an observation of what did happen, and permission to do something are different facts. Record each explicitly. Sources may inform work without authorising an external message, publication or purchase. A process can be in the library as a draft while still awaiting operational testing.

## Relationship to Palantir
Workmap adapts the separation between an ontology's semantic model and operational actions described in [Palantir's Ontology overview](https://www.palantir.com/docs/foundry/ontology/overview/). Its top-level process navigation is a Workmap design choice, not claims about Palantir's recommended organisational hierarchy. See [process modelling](processes.md) for the Machinery connection.
