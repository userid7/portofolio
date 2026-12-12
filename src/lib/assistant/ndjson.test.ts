import { describe, expect, it } from "vitest";
import type { AssistantEvent } from "./toolTurn";
import { createNdjsonReader, readNdjsonStream } from "./ndjson";

describe("createNdjsonReader", () => {
  it("buffers partial lines across split chunks", () => {
    const events: AssistantEvent[] = [];
    const reader = createNdjsonReader((ev) => events.push(ev));
    const full =
      JSON.stringify({
        type: "step",
        label: "Read the line status",
        tool: "getLineStatus",
        args: {},
        result: { ok: true, data: { packed: 12 } },
      }) + "\n";

    reader.push(full.slice(0, 11));
    expect(events).toHaveLength(0);
    reader.push(full.slice(11, 35));
    expect(events).toHaveLength(0);
    reader.push(full.slice(35));
    expect(events).toEqual([
      {
        type: "step",
        label: "Read the line status",
        tool: "getLineStatus",
        args: {},
        result: { ok: true, data: { packed: 12 } },
      },
    ]);
  });

  it("parses several events arriving in a single chunk with LF or CRLF", () => {
    const events: AssistantEvent[] = [];
    const reader = createNdjsonReader((ev) => events.push(ev));
    const chunk =
      [
        JSON.stringify({
          type: "step",
          label: "Checked the Capper",
          tool: "getStation",
          args: { id: "capper" },
          result: { ok: true, data: { status: "faulty" } },
        }),
        JSON.stringify({
          type: "proposal",
          id: "p1",
          tool: "repairStation",
          args: { id: "capper" },
          change: "Repair the Capper",
        }),
        JSON.stringify({
          type: "answer",
          text: "Capper is jammed.",
          model: "gemini-flash-lite",
          tick: 40,
        }),
      ].join("\r\n") + "\n";

    reader.push(chunk);
    expect(events.map((e) => e.type)).toEqual(["step", "proposal", "answer"]);
  });

  it("holds a trailing partial line until completed or flushed", () => {
    const events: AssistantEvent[] = [];
    const reader = createNdjsonReader((ev) => events.push(ev));
    const first = JSON.stringify({
      type: "step",
      label: "Read the line status",
      tool: "getLineStatus",
      args: {},
      result: { ok: true, data: {} },
    });
    const second = JSON.stringify({
      type: "answer",
      text: "Running normally.",
      model: "m1",
      tick: 8,
    });

    reader.push(`${first}\n${second.slice(0, 15)}`);
    expect(events).toHaveLength(1);
    reader.push(second.slice(15));
    expect(events).toHaveLength(1);
    reader.flush();
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({
      type: "answer",
      text: "Running normally.",
    });

    const truncatedEvents: AssistantEvent[] = [];
    const truncatedReader = createNdjsonReader((ev) =>
      truncatedEvents.push(ev),
    );
    truncatedReader.push('{"type":"answer","text":"cut off');
    expect(truncatedEvents).toHaveLength(0);
    truncatedReader.flush();
    expect(truncatedEvents).toEqual([{ type: "error", code: "model_down" }]);
  });

  it("ignores blank and whitespace-only lines", () => {
    const events: AssistantEvent[] = [];
    const reader = createNdjsonReader((ev) => events.push(ev));
    const line = JSON.stringify({
      type: "answer",
      text: "All stations healthy.",
      model: "m1",
      tick: 4,
    });

    reader.push(`\n   \r\n\t\n${line}\n\n   `);
    reader.flush();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "answer" });
  });

  it("reports malformed JSON or invalid event shapes as error events and continues", () => {
    const events: AssistantEvent[] = [];
    const reader = createNdjsonReader((ev) => events.push(ev));
    const valid = JSON.stringify({
      type: "answer",
      text: "Recovered.",
      model: "m1",
      tick: 12,
    });

    reader.push(`{not json\n{"type":"unknown"}\n${valid}\n`);
    expect(events).toEqual([
      { type: "error", code: "model_down" },
      { type: "error", code: "model_down" },
      { type: "answer", text: "Recovered.", model: "m1", tick: 12 },
    ]);
  });
});

describe("readNdjsonStream", () => {
  it("decodes streamed Uint8Array chunks including split multi-byte UTF-8", async () => {
    const payload = `${JSON.stringify({
      type: "answer",
      text: "Check temp \u2192 52 C",
      model: "m1",
      tick: 20,
    })}\n`;
    const bytes = new TextEncoder().encode(payload);
    const splitAt = payload.indexOf("\u2192") + 1;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, splitAt));
        controller.enqueue(bytes.slice(splitAt));
        controller.close();
      },
    });

    const events: AssistantEvent[] = [];
    await readNdjsonStream(stream, (ev) => events.push(ev));
    expect(events).toEqual([
      {
        type: "answer",
        text: "Check temp \u2192 52 C",
        model: "m1",
        tick: 20,
      },
    ]);
  });
});
