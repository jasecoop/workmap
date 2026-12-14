# Intelligence

Where to find this company's business data. Nothing here is company data. These are instructions: AI reads the connected tools live, through their MCP servers, within each person's tool access.

## Answer a business data question

1. **Name the object.** Work out which object the question is about (an order, a customer, a supplier). The objects are in `business-map/objects/`.
2. **Open its source file:** `sources/<object ID>.md`.
3. **Go to the primary tool.** `primary.tool` is the connected tool that holds the real record, and `primary.reads` is what to read there (for example `shopify` / `Orders`). Use the MCP server you've connected for that tool in your AI tool.
4. **Follow the notes.** The file's body holds rules for AI, such as filters, how records match across tools, and what to leave out. Apply them and say which source you used.
5. **Find the field.** An object property can name its field in the primary tool with `tool_field` (for example `customer_type`). Read that field; if a property has none, match it by name and say so.
6. **Use `also` only for the part it holds.** These tools hold part of the record, such as invoices for an order. Treat `suggested` entries as unconfirmed: don't rely on them until a person accepts them.
7. **No file, or `primary: null`, means no known source.** Say that AI can't answer this yet and ask where the data lives. Don't guess another tool.

Read only. Don't copy records into this workspace, and don't return personal data unless the question needs it.

## File format

One file per object in `sources/`:

```yaml
schema_version: 1
id: source.order          # source.<object ID>
kind: source
title: Order
summary: Where AI finds orders.
object: order             # object ID
primary:                  # the tool that holds the real record, or null
  tool: shopify           # connected tool ID (Resources → Tools)
  reads: Orders           # what AI reads in that tool
also:                     # other tools that hold part of the record
  - tool: xero
    reads: Invoices
suggested:                # AI proposals waiting for a person; optional
  - tool: shopify
    reads: Refunds
    role: primary         # primary | also
    reason: Shopify has a Refund record with order, reason and amount.
status: draft
owner: null
updated: 2026-12-02
sources: []
---

Notes for AI: filters, matching rules, or what to leave out.
```

A property maps to its field in the primary tool in the object's own file:

```yaml
properties:
  - id: customer_type
    title: Type
    type: enum
    options: [Restaurant, Stockist]
    required: true
    tool_field: customer_type   # the field in the primary tool; optional
```

Edit these files directly or in Workmap under **Intelligence → Sources** (and **Building blocks → Properties** for `tool_field`). Run `npx workmap check .` afterwards: it rejects unknown objects, a second file for the same object, and a tool listed twice.
