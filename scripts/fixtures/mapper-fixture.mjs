export function mapperFixture() {
  const business =
    "We service machines. Every machine has a permanent machine ID. Every service job has a permanent job ID and belongs to one machine. Jobs move from requested to approved when a service manager checks the work request. An approval records the decision before scheduling.";
  const input = {
    business,
    purpose: "Understand the service approval process.",
    questions: ["What must happen before a service job can be scheduled?"],
    sources: [],
  };
  const evidence = ["service-interview"];
  const prop = (id, title, type = "text", options = []) => ({
    id,
    title,
    type,
    options,
    description: title,
    required: true,
    primary_key: id === "id",
    unit: "",
    evidence,
    sourceMapping: "Proposed logical field; source system mapping to confirm.",
    derived: "",
  });
  const draft = {
    version: 1,
    summary:
      "Machines receive service jobs; a manager approves requested jobs before scheduling.",
    groups: [
      {
        id: "service",
        title: "Service",
        summary: "Deliver machine servicing.",
      },
    ],
    evidence: [
      {
        id: evidence[0],
        sourceId: "business-brief",
        locator: "Business description",
        excerpt: business,
      },
    ],
    objects: [
      {
        id: "machine",
        title: "Machine",
        summary: "A machine maintained by the business.",
        evidence,
        group: "service",
        primary: true,
        owner: "Service manager",
        identity: "Permanent machine ID, never a name match alone.",
        access: "Service team reads machine details.",
        properties: [prop("id", "Machine ID")],
      },
      {
        id: "service-job",
        title: "Service job",
        summary: "A request to service a particular machine.",
        evidence,
        group: "service",
        primary: true,
        owner: "Service manager",
        identity: "Permanent job ID, retained through state changes.",
        access: "Service team reads; service manager approves.",
        properties: [
          prop("id", "Job ID"),
          prop("machine_id", "Machine ID"),
          prop("status", "Status", "enum", ["requested", "approved"]),
        ],
      },
    ],
    links: [
      {
        id: "machine-has-service-job",
        title: "Has service job",
        summary: "Each service job belongs to one machine.",
        evidence,
        from: "machine",
        to: "service-job",
        cardinality: "one-to-many",
        backing: {
          object: "service-job",
          property: "machine_id",
          target_object: "machine",
          target_property: "id",
        },
      },
    ],
    actions: [
      {
        id: "approve-service-job",
        title: "Approve service job",
        summary: "Record the service manager’s approval before scheduling.",
        evidence,
        object: "service-job",
        owner: "Service manager",
        permission: "Service manager approval required.",
        parameters: [],
        preconditions: [{ property: "status", equals: "requested" }],
        effects: [{ property: "status", set: "approved" }],
        checks: ["Service manager verifies the work request."],
        implementation:
          "Definition only; scheduler write-back is not connected.",
      },
    ],
    workflows: [
      {
        title: "Request to approval",
        objects: ["machine", "service-job"],
        description:
          "A service job is requested for a machine. A service manager checks it and approves it before scheduling. Rejected requests require clarification; that exception is not yet modeled.",
      },
    ],
    competency: [
      {
        question: input.questions[0],
        answer:
          "The service manager must check and approve a requested service job.",
        objects: ["machine", "service-job"],
        evidence,
      },
    ],
    navigation: [
      {
        title: "Service operations",
        objects: ["machine", "service-job"],
        purpose: "Find a machine and its service requests.",
      },
    ],
    questions: [
      {
        question:
          "Which system supplies the permanent IDs and how should rejected requests be handled?",
        blocking: false,
      },
    ],
  };
  return { input, draft };
}
