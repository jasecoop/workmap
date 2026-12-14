// Start events describe entry points, not active subscriptions or scheduled jobs.
export function validateStarts(
  starts,
  {
    check,
    position,
    states,
    transitions,
    nodeIds,
    objects,
    processes,
    processId,
    people = [],
    groups = [],
    tools = [],
  },
) {
  check(Array.isArray(starts), "starts must be a list");
  check(
    new Set(starts.map((s) => s.id)).size === starts.length,
    "duplicate start ID",
  );
  const text = (value) => typeof value === "string" && value.trim().length > 0;
  const targets = new Set([
    ...nodeIds,
    ...states.map((s) => `state:${s.value}`),
    ...transitions.map((t) => `transition:${t.id}`),
  ]);
  for (const start of starts) {
    check(
      text(start.id) && /^[a-z][a-z0-9.-]*$/.test(start.id),
      "start needs a stable ID",
    );
    position(start);
    check(
      start.target === null || targets.has(start.target),
      "start target must be a state, action or process in this map",
    );
    if (start.handles !== undefined)
      check(
        Array.isArray(start.handles) &&
          start.handles.length === 2 &&
          start.handles.every((s) =>
            ["left", "right", "top", "bottom"].includes(s),
          ),
        "invalid start connection handles",
      );
    if (start.label !== undefined)
      check(typeof start.label === "string", "start name must be text");
    const event = start.event;
    check(
      event &&
        [
          "manual",
          "parent",
          "schedule",
          "object-change",
          "process",
          "external",
        ].includes(event.kind),
      "invalid start event kind",
    );
    if (event.kind === "schedule") {
      check(
        ["daily", "weekly", "monthly"].includes(event.frequency),
        "invalid start schedule frequency",
      );
      check(
        typeof event.time === "string" &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(event.time),
        "start schedule needs a valid time",
      );
      let zone = false;
      try {
        if (text(event.timezone)) {
          new Intl.DateTimeFormat("en", { timeZone: event.timezone });
          zone = true;
        }
      } catch {
        /* invalid zone */
      }
      check(zone, "start schedule needs a valid timezone");
      check(
        Number.isInteger(event.weekday) &&
          event.weekday >= 0 &&
          event.weekday <= 6,
        "invalid schedule weekday",
      );
      check(
        Number.isInteger(event.day) && event.day >= 1 && event.day <= 28,
        "monthly schedule day must be 1–28",
      );
      // Several weekdays, for "every Monday and Thursday".
      if (event.weekdays !== undefined)
        check(
          Array.isArray(event.weekdays) &&
            event.weekdays.length > 0 &&
            new Set(event.weekdays).size === event.weekdays.length &&
            event.weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
          "schedule weekdays must be a list of days 0–6",
        );
    }
    if (event.kind === "object-change") {
      const object = objects.find((o) => o.id === event.object);
      check(object, "unknown start object");
      const property = object.properties.find((p) => p.id === event.property);
      check(
        property && ["text", "enum"].includes(property.type),
        "start property must be a text or enum property of its object",
      );
      check(
        event.value === null || text(event.value),
        "start change value must be text or null",
      );
      if (property.type === "enum" && event.value !== null)
        check(
          property.options.includes(event.value),
          "start value is not an allowed property value",
        );
    }
    if (event.kind === "manual") {
      // Who asks (people, departments, objects such as a customer, or plain
      // names), and where requests come in (tool IDs). Both optional.
      if (event.who !== undefined) {
        check(Array.isArray(event.who), "start askers must be a list");
        for (const who of event.who) {
          const keys = ["person", "group", "object", "name"].filter((k) => who?.[k] != null);
          check(keys.length === 1, "each asker is one person, department, object or name");
          if (who.person != null)
            check(people.some((p) => p.id === who.person), `unknown person ${who.person}`);
          if (who.group != null)
            check(groups.some((g) => g.id === who.group), `unknown department ${who.group}`);
          if (who.object != null)
            check(objects.some((o) => o.id === who.object), `unknown asking object ${who.object}`);
          if (who.name != null) check(text(who.name), "an asker's name must be text");
        }
      }
      if (event.channels !== undefined) {
        check(Array.isArray(event.channels), "start channels must be a list");
        for (const id of event.channels)
          check(tools.some((t) => t.id === id), `unknown tool ${id}`);
      }
    }
    if (event.kind === "process") {
      check(
        event.process !== processId &&
          processes.some((p) => p.id === event.process),
        "unknown or self-referencing start process",
      );
      check(
        ["completed", "handoff"].includes(event.signal),
        "invalid start process signal",
      );
      if (event.handoff_object != null)
        check(
          objects.some((o) => o.id === event.handoff_object),
          "unknown handed-over object",
        );
    }
    if (event.kind === "external")
      check(
        text(event.source) && text(event.event),
        "external start needs a source and event name",
      );
  }
}
