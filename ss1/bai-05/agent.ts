import assert from "node:assert/strict";
type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: { orderId: string } }
  | { type: "tool_result"; tool_use_id: string; content: string };
type Message = { role: "user" | "assistant"; content: string | Block[] };
type Response = { stop_reason: string; content: Block[] };
// Mock Messages API: replace with an Anthropic SDK adapter for live inference.
async function model(messages: Message[]): Promise<Response> {
  const last = messages.at(-1)!;
  if (typeof last.content === "string")
    return last.content.includes("1024")
      ? {
          stop_reason: "tool_use",
          content: [
            {
              type: "tool_use",
              id: "t1",
              name: "get_order",
              input: { orderId: "1024" },
            },
          ],
        }
      : {
          stop_reason: "end_turn",
          content: [{ type: "text", text: "Xin chào!" }],
        };
  const prev = messages.at(-2);
  if (prev?.role !== "assistant") throw Error("Missing assistant tool_use");
  return {
    stop_reason: "end_turn",
    content: [
      { type: "text", text: "Đơn 1024 đang giao, dự kiến đến ngày mai." },
    ],
  };
}
async function executeTool(name: string, input: { orderId: string }) {
  return name === "get_order" && input.orderId === "1024"
    ? "DANG_GIAO; dự kiến ngày mai"
    : "Không tìm thấy đơn";
}
async function runAgent(input: string, call = model) {
  const messages: Message[] = [{ role: "user", content: input }];
  for (let i = 0; i < 20; i++) {
    const response = await call(messages);
    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason === "end_turn")
      return {
        text: response.content
          .flatMap((b) => (b.type === "text" ? [b.text] : []))
          .join("\n"),
        messages,
      };
    if (response.stop_reason !== "tool_use")
      throw Error("Lượt chưa hoàn tất: " + response.stop_reason);
    const results: Block[] = [];
    for (const b of response.content)
      if (b.type === "tool_use")
        results.push({
          type: "tool_result",
          tool_use_id: b.id,
          content: await executeTool(b.name, b.input),
        });
    if (!results.length) throw Error("Missing tool calls");
    messages.push({ role: "user", content: results });
  }
  throw Error("Vượt giới hạn an toàn");
}
const q = "Đơn 1024 của tôi đang ở đâu?";
const old = await model([{ role: "user", content: q }]);
assert.equal(
  old.content.find((b) => b.type === "text"),
  undefined,
);
console.log("BEFORE: chuỗi rỗng");
await assert.rejects(
  model([
    { role: "user", content: q },
    {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "t1", content: "DANG_GIAO" },
      ],
    },
  ]),
  /Missing assistant/,
);
console.log("BEFORE: thiếu assistant");
const result = await runAgent(q);
assert.equal(result.messages[1].role, "assistant");
assert.match(result.text, /đang giao/);
console.log("AFTER:", result.text, JSON.stringify(result.messages));
assert.equal((await runAgent("Xin chào")).text, "Xin chào!");
